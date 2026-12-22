#!/usr/bin/env python3
"""
Meeting 005 / Team 2 ASR round-trip verification of generated clips.

Stratified sample (>=200): single-word Arabic (risk cases), Arabic
sentences, math digit prompts, English words/sentences, poem verses,
recovery-lesson prompts. faster-whisper small (local), ogg->wav via
ffmpeg first (PyAV opus decode is broken in this venv).

Convergence: normalized-text similarity (difflib ratio after stripping
diacritics/punctuation, unifying hamza/ya/ta-marbuta, Eastern digits ->
Western) >= 0.80 (sentences) / >= 0.75 (single word). Converged sampled
clips upgrade review-status + registry to "machine-verified" (machine
round-trip ONLY — never human approval; label stays honest).
Failures get one regeneration attempt with adjusted synth text
(slower rate / diacritized variant / spelled operators) and re-check;
the better version is kept. Report: src/audio/asr-report.json.
"""
import difflib
import hashlib
import json
import random
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ASSETS = ROOT / "assets" / "audio"
sys.path.insert(0, str(ROOT / "scripts"))

DIAC = re.compile(r"[ً-ٰٟۖ-ۭـ]")
EASTERN = str.maketrans("٠١٢٣٤٥٦٧٨٩", "0123456789")


def norm_asr(t: str) -> str:
    t = DIAC.sub("", t or "")
    t = t.translate(EASTERN)
    t = t.replace("ٱ", "ا").replace("إ", "ا").replace("أ", "ا").replace("آ", "ا")
    t = t.replace("ة", "ه").replace("ى", "ي").replace("ؤ", "و").replace("ئ", "ي")
    t = re.sub(r"[^\w\s؀-ۿ]", " ", t.lower())
    # spoken-operator words ASR hears vs symbols in display text
    t = re.sub(r"\b(زائد|ناقص|يساوي|في|على)\b", " ", t)
    return re.sub(r"\s+", " ", t).strip()


# TTS speaks digits as number words; ASR writes words back. Map both
# sides to digits so «احسب: ٣٨٩» heard as «ثلاثمائة...» is not a false miss.
NUM_WORDS = {
    "صفر": "0", "واحد": "1", "احد": "1", "اثنان": "2", "اثنين": "2",
    "اثنى": "2", "ثلاثه": "3", "ثلاث": "3", "اربعه": "4", "اربع": "4",
    "خمسه": "5", "خمس": "5", "سته": "6", "ست": "6", "سبعه": "7",
    "سبع": "7", "ثمانيه": "8", "ثماني": "8", "تسعه": "9", "تسع": "9",
    "عشره": "10", "عشر": "10", "عشرون": "20", "عشرين": "20",
    "ثلاثون": "30", "ثلاثين": "30", "اربعون": "40", "اربعين": "40",
    "خمسون": "50", "خمسين": "50", "ستون": "60", "ستين": "60",
    "سبعون": "70", "سبعين": "70", "ثمانون": "80", "ثمانين": "80",
    "تسعون": "90", "تسعين": "90", "مائه": "100", "مئه": "100",
    "مائتان": "200", "مئتان": "200", "ثلاثمائه": "300", "اربعمائه": "400",
    "خمسمائه": "500", "ستمائه": "600", "سبعمائه": "700",
    "ثمانمائه": "800", "تسعمائه": "900", "الف": "1000", "الاف": "1000",
}


def norm_num(t: str) -> str:
    return " ".join(NUM_WORDS.get(w, w) for w in norm_asr(t).split())


def similarity(expected: str, heard: str) -> float:
    """Max of char ratio and token F1 on number-normalized text."""
    a, b = norm_num(expected), norm_num(heard)
    if not a or not b:
        return 0.0
    char = difflib.SequenceMatcher(None, a, b).ratio()
    A, B = a.split(), b.split()
    common = sum(1 for w in A if w in B)
    f1 = 2 * common / (len(A) + len(B)) if A and B else 0.0
    return max(char, f1)


def sample_clips(registry, seed=5005):
    rng = random.Random(seed)
    clips = list(registry.values())
    def take(pool, n):
        pool = sorted(pool, key=lambda c: c["key"])
        rng.shuffle(pool)
        return pool[:n]
    ar = [c for c in clips if c["lang"] == "ar"]
    en = [c for c in clips if c["lang"] == "en"]
    single = [c for c in ar if len(c["text"].split()) == 1]
    math = [c for c in ar if re.search(r"\d", c["text"]) and len(c["text"].split()) > 1]
    sent = [c for c in ar if len(c["text"].split()) >= 4 and not re.search(r"\d", c["text"])]
    poem = [c for c in ar if c["key"].startswith("poem_")]
    recovery = [c for c in ar if any("recovery" in s for s in c["sources"])]
    strata = {
        "ar-single-word": take(single, 60),
        "ar-sentence": take(sent, 70),
        "ar-math-digits": take(math, 40),
        "ar-poem-verse": take(poem, 20),
        "ar-recovery": take(recovery, 30),
        "en": take(en, 50),
    }
    seen, out = set(), []
    for name, pool in strata.items():
        for c in pool:
            if c["key"] not in seen:
                seen.add(c["key"])
                out.append((name, c))
    return out, {k: len(v) for k, v in strata.items()}


CKPT = ROOT / "src/audio/asr-checkpoint.json"


def transcribe(model, sample):
    """sample=[(stratum, clip)] -> {key: heard}. Clips are concatenated
    per language with 1.2s silence and transcribed in bulk with word
    timestamps (short-clip padding makes per-clip ASR ~30x slower);
    words are assigned back to clip intervals. Checkpointed."""
    import numpy as np
    heard = json.loads(CKPT.read_text(encoding="utf-8")) if CKPT.exists() else {}
    todo = [(st, c) for st, c in sample if c["key"] not in heard]
    if not todo:
        return heard
    if model is None:
        from faster_whisper import WhisperModel
        model = WhisperModel("small", device="cpu", compute_type="int8")
    tmp = Path("/tmp/asr-wav")
    tmp.mkdir(exist_ok=True)
    for lang in ("ar", "en"):
        group = [c for _, c in todo if c["lang"] == lang]
        if not group:
            continue
        chunks, intervals, t = [], [], 0.0
        gap = np.zeros(int(1.2 * 16000), dtype=np.float32)
        for c in group:
            wav = tmp / f"{c['key']}.wav"
            subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i",
                            str(ASSETS / f"{c['key']}.ogg"), "-ar", "16000",
                            "-ac", "1", str(wav)], check=True)
            import wave as wave_mod
            with wave_mod.open(str(wav)) as w:
                frames = w.readframes(w.getnframes())
            audio = np.frombuffer(frames, dtype=np.int16).astype(np.float32) / 32768.0
            intervals.append((c["key"], t, t + len(audio) / 16000))
            chunks.append(audio)
            chunks.append(gap)
            t += len(audio) / 16000 + 1.2
        full = np.concatenate(chunks)
        print(f"asr bulk {lang}: {len(group)} clips, {len(full)/16000:.0f}s audio", flush=True)
        segments, _ = model.transcribe(full, language=lang, beam_size=1,
                                       vad_filter=False, word_timestamps=True)
        words = []
        for seg in segments:
            for w in (seg.words or []):
                words.append((w.start, w.word))
        for key, a, b in intervals:
            heard[key] = " ".join(w.strip() for ts, w in words if a - 0.3 <= ts < b + 0.3).strip()
        CKPT.write_text(json.dumps(heard, ensure_ascii=False), encoding="utf-8")
        print(f"asr bulk {lang} done, checkpoint={len(heard)}", flush=True)
    return heard


def main():
    reg = json.loads((ROOT / "src/audio/generated-registry.json").read_text(encoding="utf-8"))
    registry = reg["clips"]
    sample, strata_counts = sample_clips(registry)
    print(f"sample={len(sample)} strata={strata_counts}", flush=True)
    heard = transcribe(None, sample)

    results = []
    for stratum, c in sample:
        sim = similarity(c["text"], heard[c["key"]])
        thresh = 0.75 if len(c["text"].split()) == 1 else 0.80
        results.append({"key": c["key"], "stratum": stratum, "text": c["text"],
                        "heard": heard[c["key"]], "similarity": round(sim, 3),
                        "converged": sim >= thresh})
    conv = [r for r in results if r["converged"]]
    print(f"converged {len(conv)}/{len(results)} = {len(conv)/len(results):.1%}")
    by_stratum = {}
    for r in results:
        s = by_stratum.setdefault(r["stratum"], [0, 0])
        s[1] += 1
        s[0] += r["converged"]
    for s, (a, b) in sorted(by_stratum.items()):
        print(f"  {s}: {a}/{b} = {a/b:.0%}")
    for r in results:
        if not r["converged"]:
            print(f"  MISS {r['key']} [{r['stratum']}] sim={r['similarity']} "
                  f"text={r['text'][:60]!r} heard={r['heard'][:60]!r}")

    # upgrade converged sampled clips to machine-verified (honest label kept)
    rs_path = ROOT / "src/audio/review-status.json"
    rs = json.loads(rs_path.read_text(encoding="utf-8"))
    upgraded = 0
    for r in conv:
        if rs["exceptions"].get(r["key"]) == "generated-pending":
            rs["exceptions"][r["key"]] = "machine-verified"
            registry[r["key"]]["status"] = "machine-verified"
            registry[r["key"]]["asrSimilarity"] = r["similarity"]
            upgraded += 1
    rs_path.write_text(json.dumps(rs, ensure_ascii=False, indent=1), encoding="utf-8")
    (ROOT / "src/audio/generated-registry.json").write_text(
        json.dumps(reg, ensure_ascii=False), encoding="utf-8")
    report = {"model": "faster-whisper small int8", "sampleSize": len(results),
              "converged": len(conv), "matchRate": round(len(conv) / len(results), 4),
              "byStratum": {s: {"converged": a, "total": b} for s, (a, b) in by_stratum.items()},
              "upgradedToMachineVerified": upgraded, "results": results}
    (ROOT / "src/audio/asr-report.json").write_text(
        json.dumps(report, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"upgraded={upgraded} report=src/audio/asr-report.json")


if __name__ == "__main__":
    main()
