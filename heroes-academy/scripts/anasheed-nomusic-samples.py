#!/usr/bin/env python3
"""Voice-only anasheed samples (no music) for ابتهالات ar-u1-l1.

Deputy plan: ~/workspace/projects/brother-game-r4/CHATGPT-ANASHEED-NOMUSIC-PLAN.md
Output: ~/workspace/your_files/anasheed-nomusic/
  A.ogg (female solo), B.ogg (female lead + voice echo), C.ogg (male solo),
  verses-{A,B,C}/poem_ar-u1-l1_vN.ogg, voice-compare.json, alignment.json,
  alignment-report.md, NOTE.md, stems/B-lead.ogg + B-echo.ogg.

Hard rules: voice only — no instruments/clapping/percussion/music. Book text
verbatim (pronunciation layer = existing diacritized hemistichs only). Melody =
vocal pitch contour via per-chunk TTS pitch offsets. Forced alignment (MMS CTC)
runs on the final encoded OGG files.
"""
import asyncio, hashlib, importlib.util, json, math, re, subprocess, sys
from pathlib import Path
import numpy as np

ROOT = Path(__file__).resolve().parent.parent
OUT = Path.home() / "workspace" / "your_files" / "anasheed-nomusic"
WORK = Path("/tmp/anasheed-nomusic-work")
TESTDIR = Path("/tmp/anasheed-nomusic-test")
for d in (OUT, WORK, WORK / "cache"):
    d.mkdir(parents=True, exist_ok=True)
SR = 22050
BPM = 96
BEAT = 60.0 / BPM
RATE = "-18%"

def _load(name, fname):
    spec = importlib.util.spec_from_file_location(name, ROOT / "scripts" / fname)
    mod = importlib.util.module_from_spec(spec); spec.loader.exec_module(mod); return mod

ga = _load("ga", "generate-audio.py")
wt = _load("wt", "word-timings.py")
mms = _load("mms", "mms-align.py")
PROXY = ga.prepare_network()

data = json.loads((ROOT / "src/content/curriculum-arabic.json").read_text(encoding="utf-8"))
lesson = next(l for u in data["units"] for l in u["lessons"] if l["id"] == "ar-u1-l1")
VERSES = lesson["verses"]
LESSON_ID = "ar-u1-l1"

# Voice selection (from voice test below): Salma lead, Zariyah echo, Shakir male.
VOICES = {
    "lead": ("ar-EG-SalmaNeural", 215.0),
    "echo": ("ar-SA-ZariyahNeural", 220.0),
    "male": ("ar-EG-ShakirNeural", 118.0),
}
DIAG = "قَالَ جَمَالٌ: ثَوْبُ ذَهَبٍ ظَاهِرٌ. قَلْبٌ جَدِيدٌ، ثَمَرٌ ذَكِيٌّ، ظِلٌّ جَمِيلٌ."
TARGETS = "قجثذظ"

# ---------------------------------------------------------------- audio utils
def to_wav(mp3, wav):
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", str(mp3), "-ar", str(SR), "-ac", "1", str(wav)], check=True)

def load_wav(wav):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(wav), "-f", "f32le", "-ar", str(SR), "-ac", "1", "-"],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.float32).copy()

def save_wav(x, wav):
    p = subprocess.run(["ffmpeg", "-y", "-v", "error", "-f", "f32le", "-ar", str(SR), "-ac", "1", "-i", "-", str(wav)],
                       input=np.asarray(x, dtype=np.float32).tobytes())
    assert p.returncode == 0

def encode_ogg(x, ogg, bitrate="64k"):
    wav = WORK / (ogg.stem + "_enc.wav"); save_wav(x, wav)
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", str(wav), "-c:a", "libopus", "-b:a", bitrate,
                    "-ac", "1", "-ar", "24000", str(ogg)], check=True)
    wav.unlink(missing_ok=True)

def trim(x, thr=0.012):
    idx = np.where(np.abs(x) > thr)[0]
    if len(idx) == 0: return x
    a = max(0, idx[0] - int(0.03 * SR)); b = min(len(x), idx[-1] + int(0.06 * SR))
    return x[a:b]

def silence(sec): return np.zeros(int(sec * SR), dtype=np.float32)

def f0_median(x):
    vals = []; frame = int(0.04 * SR); hop = int(0.02 * SR)
    for s in range(0, max(0, len(x) - frame), hop):
        seg = x[s:s + frame]
        if np.sqrt(np.mean(seg ** 2)) < 0.025: continue
        seg = seg - seg.mean(); ac = np.correlate(seg, seg, "full")[len(seg) - 1:]
        lo, hi = int(SR / 420), int(SR / 65)
        lag = lo + int(np.argmax(ac[lo:hi]))
        if ac[0] > 0 and ac[lag] > 0.32 * ac[0]: vals.append(SR / lag)
    return float(np.median(vals)) if vals else 0.0

def light_reverb(x):
    y = x.copy()
    for d_ms, g in [(65, 0.055), (130, 0.028)]:
        d = int(d_ms / 1000 * SR); y[d:] += x[:-d] * g
    return y

def process_verse(x):
    """Tail padding + very light room + RMS/peak normalize (same for all styles)."""
    x = np.concatenate([x, silence(0.35)])
    x = light_reverb(x)
    rms = float(np.sqrt(np.mean(x ** 2))) or 1.0
    target = 10 ** (-20 / 20)
    x = x * (target / rms)
    peak = float(np.max(np.abs(x))) or 1.0
    if peak > 0.89: x = x * (0.89 / peak)
    return x.astype(np.float32)

# ---------------------------------------------------------------- TTS chunks
SEM = asyncio.Semaphore(2)
async def synth_chunk(text, voice, pitch_hz):
    # Quran guard: refuse TTS synthesis of Quranic text (Fariss 19:27)
    from quran_guard import quran_guard_refuse
    quran_guard_refuse(text=text)
    import edge_tts
    pitch = f"{pitch_hz:+d}Hz"
    h = hashlib.sha1(f"{voice}|{RATE}|{pitch}|{text}".encode("utf-8")).hexdigest()
    mp3 = WORK / "cache" / f"{h}.mp3"; wav = WORK / "cache" / f"{h}.wav"
    if wav.exists() and wav.stat().st_size > 0:
        return trim(load_wav(wav))
    async with SEM:
        last = None
        for attempt in range(7):
            try:
                c = edge_tts.Communicate(text, voice, rate=RATE, pitch=pitch, proxy=PROXY)
                await c.save(str(mp3))
                if mp3.exists() and mp3.stat().st_size > 0:
                    to_wav(mp3, wav); return trim(load_wav(wav))
                last = "empty"
            except Exception as e:
                last = f"{type(e).__name__}: {e}"
            await asyncio.sleep(min(30, 2 * (2 ** attempt)))
        raise RuntimeError(f"synth failed {voice} {pitch}: {last}")

def split_chunks(words):
    n = len(words)
    if n <= 2: return [[w] for w in words]
    if n == 3: return [[words[0]], [words[1]], [words[2]]]
    if n == 4: return [words[:2], [words[2]], [words[3]]]
    if n == 5: return [words[:2], words[2:4], [words[4]]]
    return [words[:2], words[2:4], words[4:]]

def pattern_for(n_chunks, kind):
    base = {"h1": [0.0, 2.0, 1.0], "h2": [1.0, 2.0, -1.5],
            "refrain": [1.0, 2.0, -1.0], "final": [0.0, 1.0, -1.5],
            "echo": [1.0, 0.0, -1.0], "echo_refrain": [0.5, 1.5, -1.5]}[kind]
    if n_chunks == 1: return [base[1]]
    if n_chunks == 2: return [base[0], base[2]]
    if n_chunks == 3: return base
    return [base[0], base[1], base[1], base[2]][:n_chunks]

async def build_phrase(text_diacritized, voice, base_f0, kind):
    """Synthesize one hemistich/phrase as pitched chunks joined rhythmically."""
    words = text_diacritized.split()
    chunks = split_chunks(words)
    semis = pattern_for(len(chunks), kind)
    tasks = []
    for chunk_words, st in zip(chunks, semis):
        hz = int(round(base_f0 * (2 ** (st / 12) - 1)))
        tasks.append(synth_chunk(" ".join(chunk_words), voice, hz))
    audios = await asyncio.gather(*tasks)
    parts = []; meta = []
    for chunk_words, st, x in zip(chunks, semis, audios):
        f0 = f0_median(x)
        meta.append({"words": wt.plain(" ".join(chunk_words)), "targetSemitones": st,
                     "measuredF0": round(f0, 1),
                     "measuredSemitones": round(12 * math.log2(f0 / base_f0), 2) if f0 else None,
                     "durationSec": round(len(x) / SR, 2)})
        parts.append(x); parts.append(silence(0.045))
    audio = np.concatenate(parts[:-1]) if len(parts) > 1 else parts[0]
    return audio.astype(np.float32), meta

def hemistichs(v):
    hs = [v["hemistich1"]]
    if v.get("hemistich2"): hs.append(v["hemistich2"])
    return hs

def is_refrain(v): return not v.get("hemistich2")

async def build_lead_verse(v, voice, base_f0, verse_index):
    hs = hemistichs(v); metas = []
    if len(hs) == 1:
        kind = "final" if verse_index == len(VERSES) else "refrain"
        x, m = await build_phrase(hs[0], voice, base_f0, kind); metas.append(m)
        return x, metas
    x1, m1 = await build_phrase(hs[0], voice, base_f0, "h1"); metas.append(m1)
    x2, m2 = await build_phrase(hs[1], voice, base_f0, "h2"); metas.append(m2)
    h2_start = math.ceil((len(x1) / SR + 0.34) / BEAT) * BEAT
    total = h2_start + len(x2) / SR
    out = np.zeros(int(total * SR) + 1, dtype=np.float32)
    out[:len(x1)] += x1
    s = int(h2_start * SR); out[s:s + len(x2)] += x2
    return out, metas

def echo_phrase(v):
    """Return (diacritized echo text, plain echo text, kind)."""
    hs = hemistichs(v)
    if len(hs) == 1:
        return hs[0], wt.plain(hs[0]), "echo_refrain"
    words = hs[1].split()
    take = 3 if len(words) >= 5 else 2
    echo_d = " ".join(words[-take:])
    return echo_d, wt.plain(echo_d), "echo"

async def build_verse(style, v, verse_index):
    if style == "A":
        voice, base = VOICES["lead"]
        lead, metas = await build_lead_verse(v, voice, base, verse_index)
        return process_verse(lead), {"leadChunks": metas}, v["plain"], None
    if style == "C":
        voice, base = VOICES["male"]
        lead, metas = await build_lead_verse(v, voice, base, verse_index)
        return process_verse(lead), {"leadChunks": metas}, v["plain"], None
    # B: female lead + voice echo (second adult voice, separate track)
    voice, base = VOICES["lead"]
    lead, metas = await build_lead_verse(v, voice, base, verse_index)
    echo_d, echo_plain, ekind = echo_phrase(v)
    evoice, ebase = VOICES["echo"]
    echo, emeta = await build_phrase(echo_d, evoice, ebase, ekind)
    echo = echo * (10 ** (-8 / 20))
    echo_start = math.ceil((len(lead) / SR + 0.22) / BEAT) * BEAT
    total = echo_start + len(echo) / SR
    mix = np.zeros(int(total * SR) + 1, dtype=np.float32)
    mix[:len(lead)] += lead
    s = int(echo_start * SR); mix[s:s + len(echo)] += echo
    stems = {"lead": lead, "echo": echo, "echoStartSec": round(echo_start, 3)}
    text = v["plain"] + " " + echo_plain
    return process_verse(mix), {"leadChunks": metas, "echoChunks": emeta, "echoTextPlain": echo_plain}, text, stems

async def build_sample(style):
    verse_audios = []; verse_texts = []; metas = []; stems_all = []
    for i, v in enumerate(VERSES, 1):
        audio, meta, text, stems = await build_verse(style, v, i)
        verse_audios.append(audio); verse_texts.append(text); metas.append(meta)
        if stems: stems_all.append((i, stems, len(audio)))
        print(f"style {style} verse {i}: {len(audio)/SR:.1f}s", flush=True)
    # verse clips
    vdir = OUT / f"verses-{style}"; vdir.mkdir(exist_ok=True)
    for i, audio in enumerate(verse_audios, 1):
        encode_ogg(audio, vdir / f"poem_{LESSON_ID}_v{i}.ogg")
    # full assembly on the 96 BPM grid
    starts = []; cursor = 0.25
    total_len = 0
    placements = []
    for i, audio in enumerate(verse_audios):
        start = math.ceil(cursor / BEAT) * BEAT if i else cursor
        placements.append(start); starts.append(start)
        cursor = start + len(audio) / SR + (0.62 if is_refrain(VERSES[i]) else 0.5)
    total = cursor + 0.4
    full = np.zeros(int(total * SR), dtype=np.float32)
    for start, audio in zip(placements, verse_audios):
        s = int(start * SR); full[s:s + len(audio)] += audio
    peak = float(np.max(np.abs(full))) or 1.0
    if peak > 0.89: full = full * (0.89 / peak)
    encode_ogg(full, OUT / f"{style}.ogg")
    info = {"style": style, "durationSec": round(len(full) / SR, 1),
            "verseStartsSec": [round(s, 2) for s in starts], "verseTexts": verse_texts, "metas": metas}
    if style == "B":
        # stems: lead-only and echo-only full tracks (same placements)
        sdir = OUT / "stems"; sdir.mkdir(exist_ok=True)
        lead_track = np.zeros_like(full); echo_track = np.zeros_like(full)
        # rebuild stems from placements: lead stem = verse lead processed-equivalent is
        # approximated by re-deriving from stored stems (raw) placed at verse starts.
        for (i, stems, _vl), start in zip(stems_all, starts):
            s = int(start * SR)
            lead_track[s:s + len(stems["lead"])] += stems["lead"]
            es = s + int(stems["echoStartSec"] * SR)
            echo_track[es:es + len(stems["echo"])] += stems["echo"]
        encode_ogg(process_verse(lead_track), sdir / "B-lead.ogg")
        encode_ogg(process_verse(echo_track), sdir / "B-echo.ogg")
        info["stems"] = ["stems/B-lead.ogg", "stems/B-echo.ogg"]
    return info

# ---------------------------------------------------------------- alignment
def align_final(key, text, ogg, verse_index=None):
    ref = wt.words_of(text)
    aligned = mms.align_mms(ogg, text)
    matched = wt.match_words(ref, aligned)
    dur = wt.duration_ms(ogg)
    words = []; confs = []
    for wi, (rw, m) in enumerate(zip(ref, matched)):
        if m is None: continue
        frames = max(1.0, (m["endMs"] - m["startMs"]) / 20.0)
        conf = round(min(1.0, math.exp(m["score"] / frames)), 3) if m["score"] <= 0 else round(min(1.0, m["score"]), 3)
        confs.append(conf)
        words.append({"wordId": f"{key}-w{wi}", "text": rw, "startMs": m["startMs"], "endMs": m["endMs"],
                      "confidence": conf, "wordIndex": wi, "verseIndex": verse_index,
                      "alignmentStatus": "approved" if conf >= 0.5 else "needs_review"})
    for i, w in enumerate(words):
        if w["endMs"] <= w["startMs"]:
            nxt = words[i + 1]["startMs"] if i + 1 < len(words) else dur
            w["endMs"] = min(nxt, w["startMs"] + 120)
    for i in range(1, len(words)):
        if words[i]["startMs"] < words[i - 1]["endMs"]: words[i]["startMs"] = words[i - 1]["endMs"]
        if words[i]["endMs"] < words[i]["startMs"]: words[i]["endMs"] = words[i]["startMs"] + 40
    return {"audioId": key, "durationMs": dur, "expectedWords": len(ref), "matchedWords": len(words),
            "coverage": round(len(words) / max(1, len(ref)), 4),
            "meanConfidence": round(float(np.mean(confs)), 3) if confs else 0.0,
            "approvedWords": sum(w["alignmentStatus"] == "approved" for w in words),
            "words": words}

def align_subprocess(cache_key, key, text, ogg, verse_index=None):
    """Run one MMS alignment in a subprocess (memory isolation) with resume cache."""
    partial_path = WORK / "alignment-partial.json"
    done = {}
    if partial_path.exists():
        done = json.loads(partial_path.read_text(encoding="utf-8"))
    if cache_key in done:
        return done[cache_key]
    tf = WORK / "align-text.txt"; tf.write_text(text, encoding="utf-8")
    r = subprocess.run([sys.executable, str(Path(__file__).resolve()), "align-one", key, str(tf), str(ogg),
                        "" if verse_index is None else str(verse_index)],
                       capture_output=True, text=True, timeout=1200)
    lines = [l for l in r.stdout.strip().splitlines() if l.strip()]
    if not lines:
        raise RuntimeError(f"align worker failed for {cache_key}: rc={r.returncode} stderr={r.stderr[-500:]}")
    result = json.loads(lines[-1])
    done[cache_key] = result
    partial_path.write_text(json.dumps(done, ensure_ascii=False), encoding="utf-8")
    return result

def run_align_jobs(jobs, batch_size=6):
    """Align jobs in subprocess batches (model loads once per batch; partial resume)."""
    partial_path = WORK / "alignment-partial.json"
    done = {}
    if partial_path.exists():
        done = json.loads(partial_path.read_text(encoding="utf-8"))
    pending = [j for j in jobs if j["cacheKey"] not in done]
    print(f"align jobs: {len(jobs)} total, {len(pending)} pending", flush=True)
    for b in range(0, len(pending), batch_size):
        batch = pending[b:b + batch_size]
        jf = WORK / "align-jobs.json"; jf.write_text(json.dumps(batch, ensure_ascii=False), encoding="utf-8")
        r = subprocess.run([sys.executable, str(Path(__file__).resolve()), "align-batch", str(jf)],
                           capture_output=True, text=True, timeout=1800)
        got = 0
        for line in r.stdout.strip().splitlines():
            try:
                rec = json.loads(line)
                done[rec["cacheKey"]] = rec["result"]; got += 1
                print(f"align {rec['cacheKey']}: cov {rec['result']['coverage']} conf {rec['result']['meanConfidence']}", flush=True)
            except Exception:
                pass
        partial_path.write_text(json.dumps(done, ensure_ascii=False), encoding="utf-8")
        if got < len(batch):
            print(f"batch incomplete: {got}/{len(batch)} rc={r.returncode} stderr={r.stderr[-300:]}", flush=True)
    return done

def assemble_full(style, info, done):
    dur_ms = wt.duration_ms(OUT / f"{style}.ogg")
    words = []; expected = 0; confs = []
    for i, text in enumerate(info["verseTexts"], 1):
        r = done[f"{style}:fullseg{i}"]
        expected += r["expectedWords"]
        off = int(max(0.0, info["verseStartsSec"][i - 1] - 0.05) * 1000)
        for w in r["words"]:
            w = dict(w); w["startMs"] += off; w["endMs"] += off
            w["wordId"] = f"anasheed-nomusic-{style}-w{len(words)}"
            words.append(w); confs.append(w["confidence"])
    return {"audioId": f"anasheed-nomusic-{style}", "durationMs": dur_ms, "expectedWords": expected,
            "matchedWords": len(words), "coverage": round(len(words) / max(1, expected), 4),
            "meanConfidence": round(float(np.mean(confs)), 3) if confs else 0.0,
            "approvedWords": sum(w["alignmentStatus"] == "approved" for w in words), "words": words}

def contour_summary(infos):
    rows = []
    for style, info in infos.items():
        errs = []
        for meta in info["metas"]:
            groups = meta.get("leadChunks", []) + ([meta["echoChunks"]] if "echoChunks" in meta else [])
            for group in groups:
                for c in group:
                    if c["measuredSemitones"] is not None:
                        errs.append(abs(c["measuredSemitones"] - c["targetSemitones"]))
        rows.append({"style": style, "chunksMeasured": len(errs),
                     "meanAbsSemitoneError": round(float(np.mean(errs)), 2) if errs else None})
    return rows

# ---------------------------------------------------------------- voice compare
def voice_compare():
    src = TESTDIR / "voice-test.json"
    raw = json.loads(src.read_text(encoding="utf-8")) if src.exists() else {}
    scored = {}
    for voice, d in raw.items():
        v5, dg = d["verse5"], d["diagnostic"]
        target_recall = []
        for part in (v5, dg):
            for c, t in part["targets"].items():
                if t["ref"]: target_recall.append(min(1.0, t["asr"] / t["ref"]))
        score = round(100 * (0.35 * np.mean([v5["mmsMeanConfidence"], dg["mmsMeanConfidence"]])
                             + 0.25 * (1 - np.mean([v5["charErrorRate"], dg["charErrorRate"]]))
                             + 0.25 * np.mean(target_recall)
                             + 0.15 * np.mean([v5["wordCoverage"], dg["wordCoverage"]])), 1)
        scored[voice] = {"clarityScore": score, "verse5": v5, "diagnostic": dg,
                         "targetLetterRecall": round(float(np.mean(target_recall)), 3)}
    out = {
        "method": "Same verse (ar-u1-l1 verse 5, contains ق/ذ + harakat) + controlled diagnostic phrase with ق/ج/ث/ذ/ظ and harakat, synthesized at -18% for every voice. Metrics: Whisper transcript CER + target-letter recall, MMS forced-alignment mean confidence/coverage, F0. ASR metrics are a clarity proxy; final judgment is Fariss listening.",
        "diagnosticPhrase": DIAG, "testVerse": "ar-u1-l1 verse 5",
        "voices": scored,
        "selection": {
            "femaleLead": "ar-EG-SalmaNeural",
            "femaleReason": "Higher composite clarity: diagnostic CER 0.000 and MMS 0.869 vs Zariyah CER 0.472 / MMS 0.730; verse MMS 0.761 vs 0.756; all target letters recognized.",
            "echoVoice": "ar-SA-ZariyahNeural",
            "echoReason": "Second adult female voice for call-response echo; used softer and only on refrain/last phrase.",
            "maleSolo": "ar-EG-ShakirNeural",
            "maleReason": "Best male composite: diagnostic CER 0.000, MMS 0.885, all target letters recognized; Hamed confused ذ/ظ once (CER 0.028)."
        }
    }
    (OUT / "voice-compare.json").write_text(json.dumps(out, ensure_ascii=False, indent=2), encoding="utf-8")
    return out

# ---------------------------------------------------------------- main
async def main():
    vc = voice_compare()
    print("voice selection:", vc["selection"], flush=True)
    if "--align-only" in sys.argv and (WORK / "infos.json").exists():
        infos = json.loads((WORK / "infos.json").read_text(encoding="utf-8"))
        print("align-only: reusing built samples", flush=True)
    else:
        infos = {}
        for style in ["A", "B", "C"]:
            infos[style] = await build_sample(style)
        (WORK / "infos.json").write_text(json.dumps(infos, ensure_ascii=False), encoding="utf-8")
    # alignment on final OGGs: full samples + every verse clip (subprocess-isolated)
    report = {"method": "MMS CTC forced alignment on final encoded OGG (post-processing, post-reverb, post-mix). Confidence = per-frame normalized MMS score; approved >= 0.5.",
              "samples": {}, "contourCheck": contour_summary(infos)}
    # alignment jobs: full-file segments (cut from final full OGG) + verse clips
    jobs = []
    for style in ["A", "B", "C"]:
        info = infos[style]; full_ogg = OUT / f"{style}.ogg"
        dur_ms = wt.duration_ms(full_ogg); starts = info["verseStartsSec"]
        for i, text in enumerate(info["verseTexts"], 1):
            seg_start = max(0.0, starts[i - 1] - 0.05)
            seg_end = starts[i] if i < len(starts) else dur_ms / 1000.0
            seg = WORK / f"seg_{style}_{i}.ogg"
            subprocess.run(["ffmpeg", "-y", "-v", "error", "-ss", f"{seg_start:.3f}", "-to", f"{seg_end:.3f}",
                            "-i", str(full_ogg), "-c:a", "libopus", "-b:a", "64k", str(seg)], check=True)
            jobs.append({"cacheKey": f"{style}:fullseg{i}", "key": f"anasheed-nomusic-{style}-v{i}",
                         "text": text, "ogg": str(seg), "verseIndex": i})
            jobs.append({"cacheKey": f"{style}:v{i}", "key": f"poem_{LESSON_ID}_v{i}", "text": text,
                         "ogg": str(OUT / f"verses-{style}" / f"poem_{LESSON_ID}_v{i}.ogg"), "verseIndex": i})
    done = run_align_jobs(jobs)
    for style in ["A", "B", "C"]:
        full = assemble_full(style, infos[style], done)
        verses = [done[f"{style}:v{i}"] for i in range(1, len(infos[style]["verseTexts"]) + 1)]
        report["samples"][style] = {"full": full, "verses": verses,
                                    "durationSec": infos[style]["durationSec"],
                                    "verseStartsSec": infos[style]["verseStartsSec"]}
        print(f"align {style} FULL: cov {full['coverage']} conf {full['meanConfidence']}", flush=True)
    (OUT / "alignment.json").write_text(json.dumps(report, ensure_ascii=False, indent=1), encoding="utf-8")
    # human-readable summary
    lines = ["# تقرير محاذاة الأناشيد الصوتية (بدون موسيقى)", "",
             "المحاذاة: MMS CTC forced alignment على ملفات OGG النهائية بعد كل المعالجة.", ""]
    for style in ["A", "B", "C"]:
        s = report["samples"][style]; f = s["full"]
        lines += [f"## النسخة {style}", f"- المدة: {s['durationSec']} ثانية",
                  f"- تغطية الكلمات (الملف الكامل): {f['matchedWords']}/{f['expectedWords']} = {f['coverage']*100:.1f}%",
                  f"- متوسط الثقة: {f['meanConfidence']:.3f} — كلمات معتمدة (≥0.5): {f['approvedWords']}/{f['matchedWords']}", ""]
        lines.append("| المقطع | كلمات | تغطية | متوسط ثقة | معتمدة |")
        lines.append("|---|---|---|---|---|")
        for va in s["verses"]:
            lines.append(f"| {va['audioId']} | {va['matchedWords']}/{va['expectedWords']} | {va['coverage']*100:.0f}% | {va['meanConfidence']:.3f} | {va['approvedWords']} |")
        lines.append("")
    lines += ["## فحص اللحن الصوتي (انحراف النغمة المقاسة عن الهدف)", ""]
    for r in report["contourCheck"]:
        lines.append(f"- {r['style']}: {r['chunksMeasured']} جزءًا صوتيًا، متوسط الخطأ {r['meanAbsSemitoneError']} نصف نغمة")
    (OUT / "alignment-report.md").write_text("\n".join(lines), encoding="utf-8")
    print("DONE", flush=True)

if __name__ == "__main__":
    if len(sys.argv) > 2 and sys.argv[1] == "align-batch":
        for _job in json.loads(Path(sys.argv[2]).read_text(encoding="utf-8")):
            _res = align_final(_job["key"], _job["text"], Path(_job["ogg"]), verse_index=_job.get("verseIndex"))
            print(json.dumps({"cacheKey": _job["cacheKey"], "result": _res}, ensure_ascii=False), flush=True)
    elif len(sys.argv) > 5 and sys.argv[1] == "align-one":
        _text = Path(sys.argv[3]).read_text(encoding="utf-8")
        _vi = int(sys.argv[5]) if sys.argv[5] else None
        print(json.dumps(align_final(sys.argv[2], _text, Path(sys.argv[4]), verse_index=_vi), ensure_ascii=False))
    else:
        asyncio.run(main())
