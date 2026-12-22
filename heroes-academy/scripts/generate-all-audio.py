#!/usr/bin/env python3
"""
Meeting 005 / Team 2: generate a voice clip for EVERY speakable text in
EVERY built lesson of EVERY subject (Fariss order 2026-12-22: «اصوات لكل
درس من اي مادة ... وما تستهلك نت كتير شرط»).

Engine (verdict m005-C): edge-tts, Arabic ar-EG-SalmaNeural -10%,
English en-US-AriaNeural -5%, opus 12kbps mono. Lazy runtime cache only
(SW never precaches audio) => ~140KB/lesson on first play, then offline.

Honesty rules:
- Quran is NEVER synthesized (quran_guard + ayah-field exclusion);
  official-reciter clips untouched. Existing human clips untouched.
- Every new clip is registered status "generated-pending" with the label
  «مولّد آليًا — اعتماد فارس لاحقًا» in generated-registry.json and
  review-status.json exceptions. ASR round-trip (separate script) may
  upgrade sampled clips to "machine-verified" only on convergence.
- Anasheed: verbatim book texts. ar-u1-l1 verses use the existing
  no-music melodic sample A per-verse files (pending Fariss A/B/C choice);
  other poem verses are plain generated reading of the diacritized text.

Resumable: synth cache in ~/workspace/tools/heroes-audio-cache, progress
log appended to audio-gen-progress.log (repo root, not committed).
Run: ~/workspace/tools/tts-venv/bin/python scripts/generate-all-audio.py [--harvest-only]
"""
import asyncio
import hashlib
import json
import re
import subprocess
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CONTENT = ROOT / "src" / "content"
ASSETS = ROOT / "assets" / "audio"
CACHE = Path.home() / "workspace" / "tools" / "heroes-audio-cache"
CACHE.mkdir(parents=True, exist_ok=True)
LOG = ROOT / "audio-gen-progress.log"
sys.path.insert(0, str(ROOT / "scripts"))

AR_VOICE, EN_VOICE = "ar-EG-SalmaNeural", "en-US-AriaNeural"
AR_RATE, EN_RATE = "-10%", "-5%"
OPUS_BITRATE = "12k"
LABEL_AR = "مولّد آليًا — اعتماد فارس لاحقًا"

# ------------------------------------------------------------------ utils
DIACRITICS = "ًٌٍَُِّْٰٕٓٔ"


def normalize(text: str) -> str:
    """Mirror of normalizeSpokenText() in src/audio/speak.ts."""
    t = re.sub(r"\s+", " ", (text or "").strip())
    t = re.sub(r"[.!؟?]+$", "", t).strip()
    return t


def plain_len(t):
    return len("".join(ch for ch in t if ch not in DIACRITICS and not ch.isspace()))


def lang_of(text: str) -> str:
    ar = len(re.findall(r"[؀-ۿ]", text))
    en = len(re.findall(r"[A-Za-z]", text))
    return "ar" if ar >= en else "en"


EMOJI_RE = re.compile(r"[\U0001F000-\U0001FAFF☀-➿️⃣]")


def synth_clean(text: str, lang: str) -> str:
    """Text actually sent to TTS: symbols spoken as words, emoji dropped.
    Display text (TEXT_TO_KEY) is never altered."""
    t = EMOJI_RE.sub("", text)
    t = t.replace("ﷺ", "صلى الله عليه وسلم")
    if lang == "ar":
        reps = [
            ("×", " في "), ("÷", " على "), ("+", " زائد "), ("−", " ناقص "),
            ("-", " ناقص "), ("=", " يساوي "), ("<", " أصغر من "),
            (">", " أكبر من "), ("≤", " أصغر من أو يساوي "),
            ("≥", " أكبر من أو يساوي "), ("%", " بالمائة "), ("٪", " بالمائة "),
            ("_", " فراغ "), ("/", " على "), ("|", " "), ("«", " "), ("»", " "),
            ("(", " "), (")", " "), ("[", " "), ("]", " "), ("ـ", ""),
            ("ٱ", "ا"),
        ]
        # keep range dash between digits readable: ١–٤ -> من ١ إلى ٤ handled loosely
        t = re.sub(r"(\d)\s*[–—]\s*(\d)", r"\1 إلى \2", t)
        for a, b in reps:
            t = t.replace(a, b)
    else:
        t = t.replace("_", " blank ").replace("/", " ")
    t = re.sub(r"\s+", " ", t).strip(" .،")
    return t


def is_speakable(text: str) -> bool:
    t = (text or "").strip()
    if len(t) < 1:
        return False
    if re.fullmatch(r"[\d\s.,:؛!?؟\-–—+×÷=<>()\[\]«»\"'/%٪_]+", t):
        return False  # pure numbers/symbols: spoken via number clips/prompts
    if not re.search(r"[؀-ۿA-Za-z]", t):
        return False
    if t.startswith("http") or t.startswith("/") or t.endswith(".json"):
        return False
    return True


# ---------------------------------------------------------------- harvest
# Child-facing speakable fields. Parent/meta fields (sourceAr, parentTipAr,
# audioNoticeAr, rights, evidence...) are deliberately excluded.
SPEAK_FIELDS = {
    "promptAr", "prompt", "titleAr", "title", "bodyAr", "explanationAr",
    "objectiveAr", "methodAr", "visualAr", "expressionAr", "question",
    "word", "wordAr", "meaningAr", "exampleAr", "example", "sentence",
    "text", "textAr", "audioText", "descriptionAr", "hintAr", "labelAr",
    "messageAr", "testNeutralAr", "belowPassAr", "successAr", "gentleAr",
    "feedbackAr", "correctAr", "wrongAr", "hadithText", "name", "arabic",
    "target", "answer", "poetAr", "instructionAr", "welcomeAr",
    "carrierWord", "soundExample", "glyph", "letterName", "recordText",
    "exposureLabelAr", "subjectAr", "unitAr",
}
SPEAK_LIST_FIELDS = {
    "sentences", "sentencesPlain", "options", "stepsAr", "examples",
    "objectivesAr", "choices", "words",
}
# Never harvest: Quran text fields / reciter metadata / parent-only.
SKIP_FIELDS = {
    "quranText", "quranRef", "basmalaAr", "ayahs", "reciter", "sourceAr",
    "parentTipAr", "audioNoticeAr", "audioStatus", "audioSource",
    "trialLabelAr", "takhrijAr", "source", "rights", "evidence",
}
SKIP_FILES = {
    "curriculum-matrix.json", "skill-registry.json", "curriculum.json",
    "weekly-plan.json", "listening-pack.json", "skills.json",
}
SKIP_DIRS = {"book", "studio"}


class Harvest:
    def __init__(self):
        # (lang, normalized display text) -> {text, synth, lessons:set, sources:set, forced_key}
        self.items = {}
        self.lesson_texts = {}  # lesson -> set of (lang, normtext)
        self.excluded_quran = 0

    def add(self, text, lesson, source, synth=None, forced_key=None, lang=None):
        if not isinstance(text, str) or not is_speakable(text):
            return
        lang = lang or lang_of(text)
        norm = normalize(text)
        key = (lang, norm)
        it = self.items.get(key)
        if it is None:
            it = {"text": text.strip(), "synth": synth, "lang": lang,
                  "lessons": set(), "sources": set(), "forced_key": forced_key}
            self.items[key] = it
        if synth and not it["synth"]:
            it["synth"] = synth
        if forced_key and not it["forced_key"]:
            it["forced_key"] = forced_key
        if lesson:
            it["lessons"].add(lesson)
            self.lesson_texts.setdefault(lesson, set()).add(key)
        it["sources"].add(source)

    def walk(self, obj, lesson, source, field=None):
        if isinstance(obj, dict):
            # lesson attribution: dicts that look like lessons
            lid = obj.get("id")
            if isinstance(lid, str) and re.fullmatch(
                    r"(ar-u\d+-l\d+|m\d+-\d+|[a-z]{2}-[a-z0-9-]+|is-\d+-[a-z0-9]+|sc-\d+-\d+|ict-\d+-\d+)", lid) \
                    and ("titleAr" in obj or "title" in obj) and ("steps" in obj or "verses" in obj
                                                                 or "exercises" in obj or "sentencesPlain" in obj):
                lesson = lid
            if obj.get("contentCategory") == "quran" or obj.get("audioSource") == "quran-reciter":
                # Quran step: harvest only the non-Quran instruction prose.
                for k in ("titleAr", "bodyAr"):
                    if isinstance(obj.get(k), str):
                        self.add(obj[k], lesson, source)
                self.excluded_quran += 1
                return
            for k, v in obj.items():
                if k in SKIP_FIELDS:
                    continue
                if k in SPEAK_FIELDS and isinstance(v, str):
                    # 'text'/'answer'/'name'/'title' are overloaded: require
                    # letters and not an id-like token
                    if k in ("answer", "name", "text", "title", "target") and \
                            re.fullmatch(r"[a-z0-9_\-]{1,30}", v.strip()):
                        continue
                    self.add(v, lesson, source)
                elif k in SPEAK_LIST_FIELDS and isinstance(v, list):
                    for el in v:
                        if isinstance(el, str):
                            self.add(el, lesson, source)
                        else:
                            self.walk(el, lesson, source, k)
                else:
                    self.walk(v, lesson, source, k)
        elif isinstance(obj, list):
            for el in obj:
                self.walk(el, lesson, source, field)


def harvest_all() -> Harvest:
    h = Harvest()
    # --- generic walk over content JSONs
    for path in sorted(CONTENT.rglob("*.json")):
        rel = path.relative_to(CONTENT)
        if rel.name in SKIP_FILES or any(p in SKIP_DIRS for p in rel.parts):
            continue
        data = json.loads(path.read_text(encoding="utf-8"))
        lesson = None
        if rel.parts[0] == "recovery":
            lesson = rel.name.replace(".bank.json", "").replace(".json", "")
            if lesson == "index":
                continue
        h.walk(data, lesson, str(rel))

    # --- curriculum-arabic structured extras (diacritized synth, poem keys)
    curr = json.loads((CONTENT / "curriculum-arabic.json").read_text(encoding="utf-8"))
    for u in curr["units"]:
        for l in u["lessons"]:
            lid = l["id"]
            if l.get("kind") == "poem":
                for i, v in enumerate(l["verses"], 1):
                    h.add(v["plain"], lid, "curriculum-arabic.json:verse",
                          synth=v["diacritized"], forced_key=f"poem_{lid}_v{i}")
                    h.add(v["diacritized"], lid, "curriculum-arabic.json:verse-diac",
                          synth=v["diacritized"], forced_key=f"poem_{lid}_v{i}")
                    if v.get("hemistich1"):
                        h.add(v["hemistich1"], lid, "curriculum-arabic.json:hemistich")
                    if v.get("hemistich2"):
                        h.add(v["hemistich2"], lid, "curriculum-arabic.json:hemistich")
            else:
                for i, sen in enumerate(l.get("sentencesPlain", []), 1):
                    diac = (l.get("sentencesDiacritized") or [None] * i)[i - 1]
                    h.add(sen, lid, "curriculum-arabic.json:sentence", synth=diac)
                    if diac:
                        h.add(diac, lid, "curriculum-arabic.json:sentence-diac", synth=diac)
            for v in l.get("vocab", []):
                if v.get("word"):
                    h.add(v["word"], lid, "curriculum-arabic.json:vocab")
                if v.get("meaningAr"):
                    h.add(v["meaningAr"], lid, "curriculum-arabic.json:vocab-meaning")
            d = l.get("dictation") or {}
            if isinstance(d, dict) and d.get("text"):
                h.add(d["text"], lid, "curriculum-arabic.json:dictation")
            elif isinstance(d, str):
                h.add(d, lid, "curriculum-arabic.json:dictation")

    # --- app/src instruction literals + speak* literal calls
    for base in (ROOT / "app", ROOT / "src"):
        for tsx in sorted(base.rglob("*.tsx")) + sorted(base.rglob("*.ts")):
            if "clips.ts" in tsx.name:
                continue
            src = tsx.read_text(encoding="utf-8", errors="ignore")
            for m in re.finditer(r'instructionAr="([^"]+)"', src):
                h.add(m.group(1), None, f"app:{tsx.name}")
            for m in re.finditer(r"speak(?:Arabic|LessonText)?\(\s*'([^']{2,})'", src):
                h.add(m.group(1), None, f"app:{tsx.name}")
            for m in re.finditer(r'speak(?:Arabic|LessonText)?\(\s*"([^"]{2,})"', src):
                h.add(m.group(1), None, f"app:{tsx.name}")
            for m in re.finditer(r"speakEnglish\(\s*'([^']{2,})'", src):
                h.add(m.group(1), None, f"app:{tsx.name}", lang="en")
    return h


def load_existing():
    src = (ROOT / "src" / "audio" / "clips.ts").read_text(encoding="utf-8")
    clip_keys = re.findall(r'^\s*"([^"]+)": require\(', src, re.M)
    m = re.search(r"TEXT_TO_KEY[^=]*= (\{.*\});\s*$", src, re.S)
    ttk = json.loads(m.group(1))
    m2 = re.search(r"KEY_ALIAS[^=]*= (\{.*?\});", src, re.S)
    alias = json.loads(m2.group(1)) if m2 else {}
    return src, clip_keys, ttk, alias


def clip_rate(lang, synth):
    if lang == "ar" and plain_len(synth) <= 3:
        return "-25%"
    return AR_RATE if lang == "ar" else EN_RATE


def diacritize_syllable(t):
    t = t.strip()
    if len(t) == 2 and t[1] == "ا":
        return t[0] + "َا"
    if len(t) == 2 and t[1] == "و":
        return t[0] + "ُو"
    if len(t) == 2 and t[1] == "ي":
        return t[0] + "ِي"
    return t


def build_worklist(h: Harvest, ttk, clip_keys):
    """Missing unique texts -> clip jobs. Dedupe by (lang, synth)."""
    jobs = {}       # clip_key -> job
    text_map = {}   # (lang, normtext) -> clip_key (new registrations)
    by_synth = {}   # (lang, normsynth, rate) -> clip_key
    covered = 0
    for (lang, norm), it in sorted(h.items.items()):
        if norm in ttk[lang]:
            covered += 1
            continue
        synth = synth_clean(it["synth"] or it["text"], lang)
        if lang == "ar" and plain_len(synth) <= 3:
            synth = diacritize_syllable(synth)
        if not synth or not re.search(r"[؀-ۿA-Za-z0-9]", synth):
            continue
        rate = clip_rate(lang, synth)
        sig = (lang, normalize(synth), rate)
        if sig in by_synth:
            text_map[(lang, norm)] = by_synth[sig]
            jobs[by_synth[sig]]["texts"].append(it["text"])
            jobs[by_synth[sig]]["lessons"] |= it["lessons"]
            continue
        forced = it["forced_key"]
        if forced and forced not in clip_keys and forced not in jobs:
            key = forced
        elif forced and forced in clip_keys:
            # verse clip exists (v1-v4): still register the text mapping
            text_map[(lang, norm)] = forced
            covered += 1
            continue
        else:
            digest = hashlib.sha1(f"{lang}|{normalize(synth)}".encode()).hexdigest()[:10]
            key = f"gen_{lang}_{digest}"
            if key in clip_keys:  # already generated in a previous run
                text_map[(lang, norm)] = key
                covered += 1
                continue
        by_synth[sig] = key
        text_map[(lang, norm)] = key
        jobs[key] = {"key": key, "lang": lang, "text": it["text"],
                     "texts": [it["text"]], "synth": synth, "rate": rate,
                     "lessons": set(it["lessons"]), "sources": sorted(it["sources"])}
    return jobs, text_map, covered


# ------------------------------------------------------------------ synth
def log(msg):
    line = f"{time.strftime('%H:%M:%S')} {msg}"
    print(line, flush=True)
    with LOG.open("a", encoding="utf-8") as f:
        f.write(line + "\n")


async def synth_one(job, proxy, sem):
    import edge_tts
    from quran_guard import quran_guard_refuse
    quran_guard_refuse(key=job["key"], text=job["synth"])
    voice = AR_VOICE if job["lang"] == "ar" else EN_VOICE
    h = hashlib.sha1(f"{voice}|{job['rate']}|{job['synth']}".encode()).hexdigest()
    mp3 = CACHE / f"{h}.mp3"
    if mp3.exists() and mp3.stat().st_size > 0:
        return mp3
    async with sem:
        last = None
        for attempt in range(5):
            try:
                c = edge_tts.Communicate(job["synth"], voice, rate=job["rate"], proxy=proxy)
                await c.save(str(mp3))
                if mp3.exists() and mp3.stat().st_size > 0:
                    return mp3
                last = "empty file"
            except Exception as e:
                last = f"{type(e).__name__}: {e}"
                if mp3.exists():
                    mp3.unlink()
            await asyncio.sleep(min(2.0 * (attempt + 1), 12))
        raise RuntimeError(last)


def to_opus(mp3: Path) -> Path:
    ogg = mp3.with_suffix(".ogg")
    if not ogg.exists() or ogg.stat().st_size == 0:
        subprocess.run(
            ["ffmpeg", "-y", "-loglevel", "error", "-i", str(mp3),
             "-af", "silenceremove=start_periods=1:start_threshold=-45dB",
             "-c:a", "libopus", "-b:a", OPUS_BITRATE, "-ac", "1", "-ar", "24000",
             str(ogg)], check=True)
    return ogg


async def generate(jobs):
    # reuse network fix from generate-audio.py
    sys.path.insert(0, str(ROOT / "scripts"))
    import importlib.util
    spec = importlib.util.spec_from_file_location(
        "gen_audio", ROOT / "scripts" / "generate-audio.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    proxy = mod.prepare_network()

    sem = asyncio.Semaphore(10)
    done, failures = {}, []
    total = len(jobs)
    counter = [0]

    async def run(job):
        try:
            mp3 = await synth_one(job, proxy, sem)
            ogg = await asyncio.to_thread(to_opus, mp3)
            dest = ASSETS / f"{job['key']}.ogg"
            data = ogg.read_bytes()
            if not dest.exists() or dest.stat().st_size != len(data):
                dest.write_bytes(data)
            done[job["key"]] = len(data)
        except Exception as e:
            failures.append((job["key"], job["text"][:60], str(e)[:160]))
        counter[0] += 1
        if counter[0] % 100 == 0 or counter[0] == total:
            log(f"progress {counter[0]}/{total} ok={len(done)} fail={len(failures)}")

    await asyncio.gather(*(run(j) for j in jobs.values()))
    return done, failures


# ------------------------------------------------------------------ main
def main():
    harvest_only = "--harvest-only" in sys.argv
    h = harvest_all()
    src, clip_keys, ttk, alias = load_existing()
    jobs, text_map, covered = build_worklist(h, ttk, set(clip_keys))
    by_source = {}
    for j in jobs.values():
        s = j["sources"][0].split(":")[0] if j["sources"] else "?"
        by_source[s] = by_source.get(s, 0) + 1
    log(f"harvested unique texts={len(h.items)} covered_by_existing={covered} "
        f"new_clips={len(jobs)} new_text_mappings={len(text_map)} "
        f"lessons={len(h.lesson_texts)} quran_steps_excluded={h.excluded_quran}")
    for s, c in sorted(by_source.items(), key=lambda x: -x[1]):
        log(f"  source {s}: {c}")
    ar = sum(1 for j in jobs.values() if j["lang"] == "ar")
    log(f"  lang ar={ar} en={len(jobs)-ar} chars={sum(len(j['synth']) for j in jobs.values())}")
    # persist worklist for resumability/inspection
    wl = {k: {**j, "lessons": sorted(j["lessons"])} for k, j in jobs.items()}
    (ROOT / "src" / "audio" / "generated-worklist.json").write_text(
        json.dumps(wl, ensure_ascii=False), encoding="utf-8")
    if harvest_only:
        return
    done, failures = asyncio.run(generate(jobs))
    log(f"generated ok={len(done)} failures={len(failures)}")
    for k, t, e in failures[:40]:
        log(f"  FAIL {k} [{t}] {e}")
    result = {"done": done, "failures": failures,
              "text_map": {f"{l}\t{n}": k for (l, n), k in text_map.items()}}
    (ROOT / "src" / "audio" / "generated-result.json").write_text(
        json.dumps(result, ensure_ascii=False), encoding="utf-8")


if __name__ == "__main__":
    main()
