#!/usr/bin/env python3
"""
توقيتات الكلمات لمزامنة التظليل (karaoke) — خطة نائب المدير CHATGPT-POEM-SYNC-PLAN.md.

- generate: توليد مقاطع جديدة بـ edge-tts مع التقاط أحداث WordBoundary.
- align: محاذاة قسرية CTC (ONNX, MMS) على ملف OGG النهائي.
- test: الاختبار الحاسم — مقارنة حدود الكلمات بالمحاذاة على 20 بيتًا تجريبيًا.

التشغيل: ~/workspace/tools/tts-venv/bin/python scripts/word-timings.py test
"""
import asyncio, json, re, subprocess, sys, unicodedata
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))
import importlib.util
_spec = importlib.util.spec_from_file_location("genaudio", ROOT / "scripts" / "generate-audio.py")
genaudio = importlib.util.module_from_spec(_spec); _spec.loader.exec_module(genaudio)

DIA = re.compile(r"[\u064B-\u0652\u0670\u0640]")
def plain(t): return DIA.sub("", t).strip()
def words_of(text): return [w for w in re.split(r"\s+", plain(text)) if w]

# ---------------------------------------------------------------- edge-tts boundaries
async def synth_boundaries(text, proxy):
    # Quran guard: refuse TTS synthesis of Quranic text (Fariss 19:27)
    from quran_guard import quran_guard_refuse
    quran_guard_refuse(text=text)
    import edge_tts
    c = edge_tts.Communicate(text, genaudio.AR_VOICE, rate=genaudio.AR_RATE, proxy=proxy)
    audio = bytearray(); bounds = []
    async for chunk in c.stream():
        if chunk["type"] == "audio": audio.extend(chunk["data"])
        elif chunk["type"] == "WordBoundary":
            bounds.append(dict(text=chunk["text"], startMs=chunk["offset"] // 10000,
                               endMs=(chunk["offset"] + chunk["duration"]) // 10000))
    return bytes(audio), bounds

def to_final_ogg(mp3_path: Path) -> Path:
    return genaudio.to_opus(mp3_path)

def duration_ms(path: Path) -> int:
    out = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration",
                          "-of", "csv=p=0", str(path)], capture_output=True, text=True)
    return int(float(out.stdout.strip()) * 1000)

def to_wav16k(src: Path, dst: Path):
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(src),
                    "-ar", "16000", "-ac", "1", str(dst)], check=True)

# ---------------------------------------------------------------- forced alignment (Whisper word timestamps)
_session = None
def aligner_session():
    global _session
    if _session is None:
        genaudio.prepare_network()
        from faster_whisper import WhisperModel
        _session = WhisperModel(str(Path.home() / "workspace/tools/whisper-small"), device="cpu", compute_type="int8", cpu_threads=2)
    return _session

def align_words(ogg: Path, text: str):
    """Return [{text,startMs,endMs,score}] via Whisper word timestamps on the final audio.
    Whisper transcribes; we keep only words matching the reference sequentially
    (match_words downstream), so timings anchor to the known text."""
    model = aligner_session()
    wav = ogg.with_suffix(".16k.wav")
    to_wav16k(ogg, wav)
    import numpy as np
    raw = wav.read_bytes()
    # parse WAV (PCM16 mono 16k) without PyAV
    import io, wave
    with wave.open(io.BytesIO(raw)) as wf:
        frames = wf.readframes(wf.getnframes())
    audio = np.frombuffer(frames, dtype=np.int16).astype(np.float32) / 32768.0
    segments, _info = model.transcribe(audio, language="ar", word_timestamps=True,
                                       beam_size=3, vad_filter=False,
                                       initial_prompt=plain(text) if text else None)
    wav.unlink(missing_ok=True)
    out = []
    for seg in segments:
        for w in (seg.words or []):
            out.append(dict(text=w.word.strip(), startMs=int(w.start * 1000), endMs=int(w.end * 1000),
                            score=float(w.probability)))
    import gc; gc.collect()
    return out

def match_words(ref_words, timed):
    """Align timed ASR words to reference words with DP (fuzzy substitution allowed).
    Returns list parallel to ref_words: timed entry or None."""
    def norm(w):
        w = plain(w)
        w = re.sub(r"[إأآ]", "ا", w).replace("ة", "ه").replace("ى", "ي").replace("ؤ", "و").replace("ئ", "ي")
        return re.sub(r"[^\w\u0621-\u064A]", "", w)
    def sim(a, b):
        if a == b: return 1.0
        if not a or not b: return 0.0
        # levenshtein ratio
        la, lb = len(a), len(b)
        dp = list(range(lb + 1))
        for i in range(1, la + 1):
            prev, dp[0] = dp[0], i
            for j in range(1, lb + 1):
                cur = dp[j]
                dp[j] = min(dp[j] + 1, dp[j - 1] + 1, prev + (0 if a[i - 1] == b[j - 1] else 1))
                prev = cur
        return 1 - dp[lb] / max(la, lb)
    R = [norm(w) for w in ref_words]
    T = [norm(t["text"]) for t in timed]
    n, m = len(R), len(T)
    # DP: score[i][j] best aligning R[:i] with T[:j]
    NEG = -1e9
    S = [[0.0] * (m + 1) for _ in range(n + 1)]
    for i in range(1, n + 1): S[i][0] = S[i - 1][0] - 1
    for j in range(1, m + 1): S[0][j] = S[0][j - 1] - 0.5
    for i in range(1, n + 1):
        for j in range(1, m + 1):
            s = sim(R[i - 1], T[j - 1])
            match = S[i - 1][j - 1] + (2 if s >= 0.99 else (1.2 if s >= 0.6 else -2))
            S[i][j] = max(match, S[i - 1][j] - 1, S[i][j - 1] - 0.5)
    out = [None] * n
    i, j = n, m
    while i > 0 and j > 0:
        s = sim(R[i - 1], T[j - 1])
        match = S[i - 1][j - 1] + (2 if s >= 0.99 else (1.2 if s >= 0.6 else -2))
        if S[i][j] == match and s >= 0.6:
            t = dict(timed[j - 1])
            t["score"] = float(t["score"]) * (1.0 if s >= 0.99 else 0.85)
            out[i - 1] = t
            i -= 1; j -= 1
        elif S[i][j] == S[i - 1][j] - 1:
            i -= 1
        else:
            j -= 1
    return out

# ---------------------------------------------------------------- decisive test
TRIAL = [
 "يَا رَبِّ يَا نُورَ الدُّرُوبِ اِهْدِ قَلْبِي لِلصَّوَابِ",
 "فِي صَبَاحِي وَمَسَائِي أَنْتَ عَوْنِي فِي الصِّعَابِ",
 "عَلِّمِ الْقَلْبَ الرِّضَا وَامْلَأِ الدَّرْبَ بِالْخَيْرِ",
 "وَاجْعَلِ الْعِلْمَ سَبِيلِي لِأَكُونَ نُورًا لِلْغَيْرِ",
 "قَالَتِ الْأُمُّ لِابْنَتِهَا كُونِي نُورًا فِي الدِّيَارِ",
 "اِحْفَظِي الْعِلْمَ بِقَلْبِكِ يَرْفَعِ الْإِنْسَانَ لِلْعُلَا",
 "وَكُونِي لِلْخَيْرِ بَابًا تَسْعَدِي فِي كُلِّ دَارِ",
 "إِنَّمَا الْأُمُّ مَدْرَسَةٌ تُخْرِجُ الْأَجْيَالَ كِبَارًا",
 "رَعْدٌ وَبَرْقٌ فِي السَّمَا وَالْغَيْمُ يَمْشِي مُبْتَسِمًا",
 "نَزَلَ الْمَطَرُ فَرِحًا يَسْقِي الْأَرْضَ وَالزَّهْرَا",
 "عَادَتِ الطُّيُورُ تُغَنِّي وَالشَّجَرُ يَرْقُصُ خَضِرًا",
 "شُكْرًا لِلَّهِ عَلَى الْغَيْثِ يُحْيِي الْأَرْضَ وَالْبَشَرَا",
 "كَانَتْ تِينَةٌ فِي الْبُسْتَانِ تُعْطِي ثَمَرًا لِلْإِنْسَانِ",
 "قَالَتْ لَنْ أُعْطِيَ بَعْدَ الْيَوْمِ ثَمَرِي لِي وَحْدِي يَكْفِينِي",
 "فَذَبُلَتْ أَوْرَاقُهَا حُزْنًا وَجَفَّ الْعُودُ وَالْأَغْصَانُ",
 "فَالْعَطَاءُ حَيَاةٌ لِلْقَلْبِ وَالْبُخْلُ مَوْتٌ لِلْإِنْسَانِ",
 "يَطْلُعُ الْقَمَرُ فِي اللَّيْلِ يَنْشُرُ النُّورَ عَلَى الدَّرْبِ",
 "عَلَمُ بِلَادِي يَرْفَرِفُ فَوْقَ السَّوَارِي عَالِيًا",
 "بِلَادِي بِلَادِي يَا أَغْلَى بِلَادِ فِدَاكِ حَيَاتِي وَرُوحِي وَقَلْبِي",
 "سَأَبْنِيكِ بِالْعِلْمِ يَا وَطَنِي وَأَرْفَعُ اسْمَكِ بَيْنَ الْأُمَمِ",
]

def percentile(vals, q):
    if not vals: return 0
    s = sorted(vals); i = min(len(s) - 1, int(round(q * (len(s) - 1)))); return s[i]

async def decisive_test():
    proxy = genaudio.prepare_network()
    work = Path(__file__).parent.parent / ".timing-work"; work.mkdir(exist_ok=True)
    start_err, end_err, covered, total = [], [], 0, 0
    rows = []
    for i, text in enumerate(TRIAL, 1):
        mp3 = work / f"trial-{i:02d}.mp3"
        ogg = work / f"trial-{i:02d}.ogg"
        bounds = []
        if ogg.exists() and ogg.stat().st_size > 0:
            # resume: re-synth only to capture boundaries (audio identical voice/rate)
            audio, bounds = await synth_boundaries(text, proxy)
        else:
            audio, bounds = await synth_boundaries(text, proxy)
            mp3.write_bytes(audio)
            ogg = to_final_ogg(mp3)
        dur = duration_ms(ogg)
        aligned = align_words(ogg, text)
        ref = words_of(text)
        bmatch = match_words(ref, bounds)
        amatch = match_words(ref, aligned)
        n_cov = 0
        for rw, b, a in zip(ref, bmatch, amatch):
            total += 1
            if b and a:
                covered += 1; n_cov += 1
                start_err.append(abs(b["startMs"] - a["startMs"]))
                end_err.append(abs(b["endMs"] - a["endMs"]))
        rows.append(dict(trial=i, words=len(ref), covered=n_cov, durationMs=dur,
                         bounds=len(bounds), aligned=len(aligned)))
        print(f"trial {i}: words={len(ref)} covered={n_cov} dur={dur}ms bounds={len(bounds)} aligned={len(aligned)}")
    mae_s = sum(start_err) / max(1, len(start_err)); mae_e = sum(end_err) / max(1, len(end_err))
    p95_s = percentile(start_err, 0.95)
    cov = covered / max(1, total) * 100
    report = dict(trials=rows, totalWords=total, coveredWords=covered, coveragePct=round(cov, 2),
                  startMAEms=round(mae_s, 1), startP95ms=p95_s, endMAEms=round(mae_e, 1),
                  acceptance=dict(startMAE_le_80=mae_s <= 80, startP95_le_150=p95_s <= 150,
                                  endMAE_le_100=mae_e <= 100, coverage_ge_98=cov >= 98))
    report["verdict"] = ("adopt-edge-boundaries" if all(report["acceptance"].values()) else "use-forced-alignment")
    out = ROOT / "TIMING-DECISION.json"
    out.write_text(json.dumps(report, ensure_ascii=False, indent=1), encoding="utf-8")
    print(json.dumps(report, ensure_ascii=False, indent=1))

# ---------------------------------------------------------------- generate timings for sync clips
def sync_clip_texts():
    """{clipKey: displayText} for every clip that gets word-sync highlighting."""
    out = {}
    curr = json.loads((ROOT / "src/content/curriculum-arabic.json").read_text(encoding="utf-8"))
    for u in curr["units"]:
        for l in u["lessons"]:
            if l["kind"] == "poem":
                for i, v in enumerate(l["verses"], 1):
                    out[f"poem_{l['id']}_v{i}"] = v["plain"]
            else:
                for i, sen in enumerate(l["sentencesPlain"], 1):
                    out[f"curr_{l['id']}_s{i}"] = sen
    flu = json.loads((ROOT / "src/content/arabic-fluency.json").read_text(encoding="utf-8"))
    for lvl in flu["levels"]:
        for t in lvl["texts"]:
            for i, sen in enumerate(t["sentencesPlain"], 1):
                out[f"flu_{t['id']}_s{i}"] = sen
    stories = json.loads((ROOT / "src/content/stories.json").read_text(encoding="utf-8"))
    for st in stories:
        n = st["id"].split("-")[-1]
        for j, sen in enumerate(st["sentences"]):
            out[f"ar_storysen_{n}_{j}"] = sen
    return out

def generate_timings():
    texts = sync_clip_texts()
    assets = ROOT / "assets" / "audio"
    partial_path = ROOT / ".timing-work" / "timings-partial.json"
    timings = {}
    if partial_path.exists():
        timings = json.loads(partial_path.read_text(encoding="utf-8"))
        print(f"resuming with {len(timings)} clips already aligned")
    stats = dict(clips=0, approved=0, needsReview=0, missingAudio=0, wordsTotal=0, wordsMatched=0, lowConfWords=0)
    sample = []
    keys = sorted(texts.keys())
    for idx, key in enumerate(keys):
        if key in timings:
            continue
        ogg = assets / f"{key}.ogg"
        if not ogg.exists():
            stats["missingAudio"] += 1
            continue
        text = texts[key]
        ref = words_of(text)
        try:
            aligned = align_words(ogg, text)
        except Exception as e:
            print(f"{key}: align failed {e}")
            stats["needsReview"] += 1
            continue
        matched = match_words(ref, aligned)
        dur = duration_ms(ogg)
        words = []
        all_ok = True
        for wi, (rw, m) in enumerate(zip(ref, matched)):
            stats["wordsTotal"] += 1
            if m is None:
                all_ok = False
                continue
            stats["wordsMatched"] += 1
            conf = round(float(m["score"]), 3)
            status = "approved" if conf >= 0.6 else "needs_review"
            if status == "needs_review":
                all_ok = False; stats["lowConfWords"] += 1
            words.append(dict(wordId=f"{key}-w{wi}", text=rw, startMs=m["startMs"], endMs=m["endMs"],
                              confidence=conf, lineIndex=0, wordIndex=wi, alignmentStatus=status))
        # monotonic fix: clamp overlaps to previous end
        for i in range(1, len(words)):
            if words[i]["startMs"] < words[i - 1]["endMs"]:
                words[i]["startMs"] = words[i - 1]["endMs"]
            if words[i]["endMs"] < words[i]["startMs"]:
                words[i]["endMs"] = words[i]["startMs"] + 40
        review = "approved" if (all_ok and len(words) == len(ref)) else "needs_review"
        timings[key] = dict(audioId=key, textVersion=1, durationMs=dur,
                            alignmentMethod="whisper-word-timestamps", alignmentVersion="faster-whisper-small-int8",
                            reviewStatus=review, words=words)
        stats["clips"] += 1
        stats["approved" if review == "approved" else "needsReview"] += 1
        if idx < 100:
            sample.append(dict(key=key, words=len(ref), matched=len(words), review=review,
                               minConf=min([w["confidence"] for w in words], default=0)))
        if idx % 25 == 0:
            print(f"...{idx}/{len(keys)} {key} {review}", flush=True)
            partial_path.write_text(json.dumps(timings, ensure_ascii=False), encoding="utf-8")
    out = ROOT / "src/audio/timings.json"
    out.write_text(json.dumps(timings, ensure_ascii=False), encoding="utf-8")
    report = dict(stats=stats, sample100=sample,
                  sampleCoveragePct=round(100 * sum(s["matched"] for s in sample) / max(1, sum(s["words"] for s in sample)), 2),
                  sampleApproved=sum(1 for s in sample if s["review"] == "approved"))
    (ROOT / "TIMING-VALIDATION.json").write_text(json.dumps(report, ensure_ascii=False, indent=1), encoding="utf-8")
    print(json.dumps(stats, ensure_ascii=False, indent=1))

if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else "test"
    if cmd == "test":
        asyncio.run(decisive_test())
    elif cmd == "generate":
        generate_timings()
