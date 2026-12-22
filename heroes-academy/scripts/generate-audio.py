#!/usr/bin/env python3
"""
Generate recorded voice clips for Heroes Academy with edge-tts.

Output: src/audio/clips.ts (base64 opus clips + key/text maps).
Run with the project venv:  ~/workspace/tools/tts-venv/bin/python scripts/generate-audio.py
Voices: Arabic ar-EG-SalmaNeural (rate -10%), English en-US-AriaNeural.
To swap in true human recordings later, keep the same keys (see AUDIO.md).
"""
import asyncio
import base64
import hashlib
import json
import os
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CONTENT = ROOT / "src" / "content"
CACHE = Path.home() / "workspace" / "tools" / "heroes-audio-cache"
CACHE.mkdir(parents=True, exist_ok=True)

AR_VOICE = "ar-EG-SalmaNeural"
EN_VOICE = "en-US-AriaNeural"
AR_RATE = "-10%"
EN_RATE = "-5%"
OPUS_BITRATE = "12k"


def normalize(text: str) -> str:
    """Mirror of normalizeSpokenText() in src/audio/speak.ts."""
    t = re.sub(r"\s+", " ", text.strip())
    t = re.sub(r"[.!؟?]+$", "", t).strip()
    return t


# ---------------------------------------------------------------- clip plan
def collect_clips():
    """Return list of dicts: {key, lang, text, extra_texts, synth_text?}"""
    clips = []

    def add(key, lang, text, extra_texts=None, synth_text=None):
        # Quran guard: refuse TTS synthesis of Quran-tagged clips (Fariss 19:27)
        from quran_guard import quran_guard_refuse
        quran_guard_refuse(key=key, text=synth_text or text)
        clips.append({"key": key, "lang": lang, "text": text,
                      "extra_texts": extra_texts or [], "synth_text": synth_text})

    def load(name):
        return json.loads((CONTENT / name).read_text(encoding="utf-8"))

    letters = load("arabic-letters.json")
    for i, l in enumerate(letters, 1):
        add(l["audioKey"], "ar", f"{l['name']}، {l['word']}")
        add(f"ar_name_{i:02d}", "ar", l["name"])
        add(f"ar_prompt_letter_{i:02d}", "ar", f"اختر حرف {l['name']}",
            extra_texts=[f"اختر حرف «{l['name']}»"])
        add(f"ar_prompt_wordstart_{i:02d}", "ar", f"أي كلمة تبدأ بحرف «{l['name']}»؟")
        add(f"ar_prompt_fatha_{i:02d}", "ar", f"اختر حرف «{l['name']}» بالفتحة")
        add(f"ar_prompt_readfatha_{i:02d}", "ar", f"اختر قراءة «{l['name']}» بالفتحة")
        fatha = (l.get("harakat") or {}).get("fatha") or l.get("sound") or l["name"]
        add(f"ar_sound_{i:02d}", "ar", l.get("sound") or l["name"], synth_text=fatha)
        add(f"ar_instr_letter_{i:02d}", "ar",
            f"نتعلم حرف {l['name']}. اسمع صوته، وانظر إلى أشكاله ونقاطه، ثم تدرّب خطوة خطوة")
        add(f"ar_instr_write_{i:02d}", "ar",
            f"تتبّع حرف {l['name']} بإصبعك فوق الحرف الرمادي، من اليمين إلى اليسار")
        for hk, hv in (l.get("harakat") or {}).items():
            if hv:
                add(f"ar_haraka_{i:02d}_{hk}", "ar", hv)
    add("ar_prompt_sound", "ar", "اسمع الصوت واختر الحرف الصحيح")

    harakat = load("harakat.json")
    for lesson in harakat:
        add(f"haraka_desc_{lesson['id']}", "ar", lesson["explanation"])
        for j, ex in enumerate(lesson.get("examples", [])):
            add(f"haraka_ex_{lesson['id']}_{j}", "ar", ex)
        for j, ex in enumerate(lesson.get("exercises", [])):
            add(f"haraka_prompt_{lesson['id']}_{j}", "ar", ex["prompt"])

    words = load("arabic-words.json")
    for w in words:
        n = w["id"].split("-")[-1]
        add(f"ar_word_{n}", "ar", w["word"])
        add(f"ar_prompt_wordpic_{n}", "ar", f"اقرأ الكلمة واختر صورتها: {w['word']}")

    stories = load("stories.json")
    for st in stories:
        n = st["id"].split("-")[-1]
        add(f"ar_story_{n}", "ar", " ".join(st["sentences"]))
        add(f"ar_storyq_{n}", "ar", f"{' '.join(st['sentences'])} — {st['question']}")
        for j, sen in enumerate(st["sentences"]):
            add(f"ar_storysen_{n}_{j}", "ar", sen)

    en_letters = load("english-letters.json")
    for e in en_letters:
        add(e["audioKey"], "en", f"{e['upper']}. {e['word']}. {e['sentence']}")
        add(f"en_prompt_letter_{e['upper']}", "en", f"Which letter is {e['upper']}?")
        add(f"en_word_{e['upper']}", "en", e["word"])
        add(f"en_name_{e['upper']}", "en", e["upper"])

    topics = load("english-topics.json")
    for t in topics:
        for it in t["items"]:
            add(it["audioKey"], "en", it["word"])
            if it.get("example"):
                add(f"{it['audioKey']}_ex", "en", it["example"])

    # --- round-1 content: phonics, dictation, reading, writing, word problems
    ar_ph = load("arabic-phonics.json")
    for st in ar_ph["stages"]:
        if st.get("descriptionAr"):
            add(f"phstage_desc_{st['id']}", "ar", st["descriptionAr"])
        for d in st["drills"]:
            if d.get("audioText"):
                add(f"ph_{d['id']}", "ar", d["audioText"])

    dictation = load("dictation.json")
    for lvl in dictation["levels"]:
        for it in lvl["items"]:
            add(f"dict_{it['id']}", "ar", it["audioText"])

    en_ph = load("english-phonics.json")
    for st in en_ph["stages"]:
        for d in st["drills"]:
            if d.get("audioText"):
                add(f"enph_{d['id']}", "en", d["audioText"])
    for sw in en_ph.get("sightWords", []):
        add(f"ensight_{sw['word']}", "en", sw["sentence"])
        add(f"ensightw_{sw['word']}", "en", sw["word"])

    en_read = load("english-reading.json")
    for lvl in en_read["levels"]:
        for t in lvl["texts"]:
            add(f"enread_full_{t['id']}", "en", " ".join(t["sentences"]))
            for j, sen in enumerate(t["sentences"]):
                add(f"enread_{t['id']}_{j}", "en", sen)

    en_write = load("english-writing.json")
    for ans in sorted({e["answer"] for e in en_write["exercises"]}):
        h = hashlib.sha1(ans.encode("utf-8")).hexdigest()[:8]
        add(f"enwrite_ans_{h}", "en", ans)

    for wp in load("word-problems.json"):
        add(f"ar_wp_{wp['id'].split('-')[-1]}", "ar", wp["textAr"])

    similar = load("similar-letters.json")
    for group in similar.get("shapeGroups", []) + similar.get("soundGroups", []):
        for d in group["drills"]:
            add(f"sim_prompt_{d['id']}", "ar", d["promptAr"])

    # --- Arabic fluency texts: model reading audio from diacritized text
    flu = load("arabic-fluency.json")
    for lvl in flu["levels"]:
        for t in lvl["texts"]:
            for i, sen in enumerate(t["sentencesDiacritized"], 1):
                add(f"flu_{t['id']}_s{i}", "ar", t["sentencesPlain"][i - 1], synth_text=sen)

    # --- curriculum (Sudanese grade 4): poem verses, reading sentences, vocab
    curr_ar = load("curriculum-arabic.json")
    for u in curr_ar["units"]:
        for l in u["lessons"]:
            if l["kind"] == "poem":
                for i, v in enumerate(l["verses"], 1):
                    add(f"poem_{l['id']}_v{i}", "ar", v["plain"], synth_text=v["diacritized"])
            else:
                for i, sen in enumerate(l["sentencesPlain"], 1):
                    add(f"curr_{l['id']}_s{i}", "ar", sen, synth_text=l["sentencesDiacritized"][i - 1])
            for v in l["vocab"]:
                add(f"currvocab_{hashlib.sha1(v['word'].encode('utf-8')).hexdigest()[:8]}", "ar", v["word"])
            for q in l["questions"]:
                add(f"currq_{q['id']}", "ar", q["promptAr"])

    # Assessment hard-coded prompts (spoken via promptAr fallback)
    add("ar_assess_static_1", "ar", "The cat drinks milk. — ماذا تشرب القطة؟")
    add("ar_assess_static_2", "ar", "I go to school by bus. — كيف أذهب إلى المدرسة؟")
    add("ar_assess_static_3", "ar", "اختر الحرف الناقص: _at تعني قطة")
    add("ar_assess_static_4", "ar", "رتّب الجملة: hero / am / I")

    # Screen instructions: literal instructionAr strings from app screens
    app_dir = ROOT / "app"
    seen_instr = set()
    for tsx in sorted(app_dir.rglob("*.tsx")):
        src = tsx.read_text(encoding="utf-8")
        for m in re.finditer(r'instructionAr="([^"]+)"', src):
            txt = m.group(1)
            if txt in seen_instr:
                continue
            seen_instr.add(txt)
            h = hashlib.sha1(txt.encode("utf-8")).hexdigest()[:8]
            add(f"ar_instr_{h}", "ar", txt)

    # Shop game questions: enumerate every reachable combination
    shop_src = (app_dir / "games" / "shop.tsx").read_text(encoding="utf-8")
    items = [(m.group(1), m.group(2), int(m.group(3)))
             for m in re.finditer(r"\{ e: '([^']+)', name: '([^']+)', price: (\d+) \}", shop_src)]
    emoji_re = re.compile(r"[\U0001F300-\U0001FAFF☀-➿️]")
    L = len(items)
    shop_texts = set()
    for r in range(L):
        a, b, c = items[r % L], items[(r + 2) % L], items[(r + 4) % L]
        shop_texts.add(f"اشتريت {a[0]} {a[1]} بـ{a[2]} و{b[0]} {b[1]} بـ{b[2]}. كم دفعت؟")
        shop_texts.add(f"اشتريت {a[0]} {a[1]} بـ{a[2]} و{b[0]} {b[1]} بـ{b[2]} و{c[0]} {c[1]} بـ{c[2]}. كم دفعت؟")
        for total, paid in {(a[2] + b[2], a[2] + b[2] + 2), (a[2] + b[2], a[2] + b[2] + 5),
                            (a[2] + b[2] + c[2], a[2] + b[2] + c[2] + 5)}:
            shop_texts.add(f"دفعت {paid} جنيهًا وثمن المشتريات {total}. كم الباقي الذي يرجع إليك؟")
    for txt in sorted(shop_texts):
        h = hashlib.sha1(txt.encode("utf-8")).hexdigest()[:8]
        add(f"shop_q_{h}", "ar", txt, synth_text=re.sub(r"\s+", " ", emoji_re.sub("", txt)).strip())

    numbers = [
        (0, "صفر"), (1, "واحد"), (2, "اثنان"), (3, "ثلاثة"), (4, "أربعة"),
        (5, "خمسة"), (6, "ستة"), (7, "سبعة"), (8, "ثمانية"), (9, "تسعة"),
        (10, "عشرة"), (11, "أحد عشر"), (12, "اثنا عشر"), (13, "ثلاثة عشر"),
        (14, "أربعة عشر"), (15, "خمسة عشر"), (16, "ستة عشر"), (17, "سبعة عشر"),
        (18, "ثمانية عشر"), (19, "تسعة عشر"), (20, "عشرون"), (30, "ثلاثون"),
        (40, "أربعون"), (50, "خمسون"), (60, "ستون"), (70, "سبعون"),
        (80, "ثمانون"), (90, "تسعون"), (100, "مائة"),
    ]
    for n, word in numbers:
        add(f"ar_num_{n}", "ar", word, extra_texts=[str(n)])

    # All unique math prompts (spoken in math screen, assessment, review, maze, daily)
    math = load("math-exercises.json")
    for p in sorted({m["prompt"] for m in math}):
        h = hashlib.sha1(p.encode("utf-8")).hexdigest()[:8]
        add(f"ar_math_prompt_{h}", "ar", p)

    # Fixed phrases (feedback + hero lines)
    add("ar_phrase_success", "ar", "أحسنت يا بطل")
    add("ar_phrase_gentle", "ar", "محاولة جميلة، جرّب مرة أخرى")
    add("ar_phrase_welcome", "ar", "أهلاً بك يا بطل!")
    add("ar_phrase_encourage", "ar", "أنت قريب جدًا، حاول مرة أخرى")
    add("ar_phrase_celebrate", "ar", "رائع! أنجزت مهمة جديدة")
    add("ar_phrase_welcome_full", "ar",
        "أهلاً بك في أكاديمية الأبطال. كل يوم تتعلم حاجة جديدة، كل يوم بتصبح بطلاً")

    return clips


# ------------------------------------------------------------------ network
def prepare_network():
    """Handle the sandbox egress proxy (MITM CA + Connection header quirk). No-ops elsewhere."""
    proxy = os.environ.get("https_proxy") or os.environ.get("HTTPS_PROXY")
    egress_ca = Path("/usr/local/share/ca-certificates/hatch-egress-ca.crt")
    if egress_ca.exists():
        combined = Path("/tmp/combined-ca.pem")
        if not combined.exists():
            combined.write_bytes(
                Path("/etc/ssl/certs/ca-certificates.crt").read_bytes() + egress_ca.read_bytes()
            )
        import certifi

        certifi.where = lambda: str(combined)  # noqa: E731
    try:
        import inspect
        import textwrap

        import aiohttp.client as ac

        src = textwrap.dedent(inspect.getsource(ac.ClientSession._ws_connect))
        patched = src.replace(
            'resp.headers.get(hdrs.CONNECTION, "").lower() != "upgrade"',
            '"upgrade" not in resp.headers.get(hdrs.CONNECTION, "").lower()',
        )
        if patched != src:
            ns = dict(vars(ac))
            exec(patched, ns)  # noqa: S102 - local build tool patch
            ac.ClientSession._ws_connect = ns["_ws_connect"]
    except Exception as e:  # patch is best-effort
        print(f"note: aiohttp patch skipped ({e})")
    return proxy


DIACRITICS = "ًٌٍَُِّْٰٕٓٔ"
def plain_len(t):
    return len("".join(ch for ch in t if ch not in DIACRITICS and not ch.isspace()))

def diacritize_syllable(t):
    """Make madd explicit so TTS pronounces harakat correctly: با->بَا بو->بُو بي->بِي."""
    t = t.strip()
    if len(t) == 2 and t[1] == "ا":
        return t[0] + "َا"
    if len(t) == 2 and t[1] == "و":
        return t[0] + "ُو"
    if len(t) == 2 and t[1] == "ي":
        return t[0] + "ِي"
    return t

def clip_rate(c):
    """Single-syllable Arabic clips get a slower rate for clear harakat."""
    if c["lang"] == "ar" and plain_len(c["synth_text"] or c["text"]) <= 3:
        return "-25%"
    return AR_RATE if c["lang"] == "ar" else EN_RATE

async def synth_one(text, lang, proxy, sem, rate=None):
    import edge_tts

    voice = AR_VOICE if lang == "ar" else EN_VOICE
    rate = rate or (AR_RATE if lang == "ar" else EN_RATE)
    h = hashlib.sha1(f"{voice}|{rate}|{text}".encode("utf-8")).hexdigest()
    mp3 = CACHE / f"{h}.mp3"
    if mp3.exists() and mp3.stat().st_size > 0:
        return mp3
    async with sem:
        last = None
        for attempt in range(3):
            try:
                c = edge_tts.Communicate(text, voice, rate=rate, proxy=proxy)
                await c.save(str(mp3))
                if mp3.exists() and mp3.stat().st_size > 0:
                    return mp3
                last = "empty file"
            except Exception as e:  # retry transient network errors
                last = f"{type(e).__name__}: {e}"
            await asyncio.sleep(1.5 * (attempt + 1))
        raise RuntimeError(last)


def to_opus(mp3: Path) -> Path:
    ogg = mp3.with_suffix(".ogg")
    if not ogg.exists() or ogg.stat().st_size == 0:
        subprocess.run(
            [
                "ffmpeg", "-y", "-loglevel", "error", "-i", str(mp3),
                "-af", "silenceremove=start_periods=1:start_threshold=-45dB",
                "-c:a", "libopus", "-b:a", OPUS_BITRATE, "-ac", "1", "-ar", "24000",
                str(ogg),
            ],
            check=True,
        )
    return ogg


async def main():
    proxy = prepare_network()
    plan = collect_clips()

    # Dedup identical (lang, normalized synth text): first key owns the audio, others alias it.
    owner = {}  # (lang, normtext) -> key
    unique = []
    key_alias = {}
    for c in plan:
        st = c["synth_text"] or c["text"]
        if c["lang"] == "ar" and plain_len(st) <= 3:
            st = diacritize_syllable(st)
            c["synth_text"] = st
        sig = (c["lang"], normalize(st), clip_rate(c))
        if sig in owner:
            key_alias[c["key"]] = owner[sig]
        else:
            owner[sig] = c["key"]
            unique.append(c)
    print(f"planned keys: {len(plan)}  unique clips to synthesize: {len(unique)}")

    sem = asyncio.Semaphore(6)
    results = {}
    failures = []

    async def job(c):
        try:
            mp3 = await synth_one(c["synth_text"] or c["text"], c["lang"], proxy, sem, rate=clip_rate(c))
            results[c["key"]] = to_opus(mp3)
        except Exception as e:
            failures.append((c["key"], c["text"], str(e)))

    await asyncio.gather(*(job(c) for c in unique))
    print(f"synthesized: {len(results)}  failures: {len(failures)}")
    for k, t, e in failures:
        print(f"  FAIL {k} [{t}] {e}")

    text_to_key = {"ar": {}, "en": {}}
    for c in plan:
        target = key_alias.get(c["key"], c["key"])
        if target not in results:
            continue
        text_to_key[c["lang"]][normalize(c["text"])] = target
        for extra in c["extra_texts"]:
            text_to_key[c["lang"]][normalize(extra)] = target

    # Emit .ogg asset files + a require() map (lazy-loaded on web, bundled on native).
    assets_dir = ROOT / "assets" / "audio"
    assets_dir.mkdir(parents=True, exist_ok=True)
    total_bytes = 0
    for k, ogg in results.items():
        dest = assets_dir / f"{k}.ogg"
        data = ogg.read_bytes()
        if not dest.exists() or dest.stat().st_size != len(data):
            dest.write_bytes(data)
        total_bytes += len(data)
    # Remove stale assets no longer in the plan
    for f in assets_dir.glob("*.ogg"):
        if f.stem not in results:
            f.unlink()

    clips_sorted = sorted(results)
    out = ROOT / "src" / "audio" / "clips.ts"
    # Quran guard (meeting 005, Team 3): official-reciter quran_* clips and
    # nasheed samples are NOT TTS products — preserve their require lines
    # verbatim across regeneration so a TTS run can never strip the
    # complete reciter set (283 ayahs + basmala) from clips.ts.
    preserved = []
    if out.exists():
        for line in out.read_text(encoding="utf-8").splitlines():
            m = re.match(r'\s*"(quran_[^"]+|nasheed_sample_[^"]+)":\s*require\(', line)
            if m and m.group(1) not in results:
                preserved.append(line)
    lines = [
        "// GENERATED by scripts/generate-audio.py — do not edit manually.",
        f"// Voices: {AR_VOICE} (rate {AR_RATE}), {EN_VOICE} (rate {EN_RATE}); opus {OPUS_BITRATE} mono assets in assets/audio/.",
        "// To use true human recordings, replace the .ogg files under the same keys (see AUDIO.md).",
        "// quran_* lines: official-reciter Alafasy clips preserved across regeneration (never TTS).",
        f"export const CLIP_COUNT = {len(clips_sorted) + len(preserved)};",
        "export const CLIPS: Record<string, number> = {",
    ]
    for k in clips_sorted:
        lines.append(f"  {json.dumps(k)}: require('../../assets/audio/{k}.ogg'),")
    lines.extend(preserved)
    lines.append("};")
    lines.append(f"export const KEY_ALIAS: Record<string, string> = {json.dumps(key_alias, ensure_ascii=False)};")
    lines.append(f"export const TEXT_TO_KEY: {{ ar: Record<string, string>; en: Record<string, string> }} = {json.dumps(text_to_key, ensure_ascii=False)};")
    lines.append("")
    out.write_text("\n".join(lines), encoding="utf-8")
    print(f"wrote {out}  clips={len(clips_sorted)}  audio_total={total_bytes/1e6:.2f} MB  clips.ts={out.stat().st_size/1e3:.0f} KB")
    if failures:
        sys.exit(2)


if __name__ == "__main__":
    asyncio.run(main())
