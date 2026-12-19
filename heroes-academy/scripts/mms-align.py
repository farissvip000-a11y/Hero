#!/usr/bin/env python3
"""MMS CTC forced-alignment pass for word-sync timings.

Whisper transcription matching left many clips needs_review (low word
confidence on poetic Arabic). MMS forced alignment aligns the exact known
text, so coverage should be near-complete. Each clip runs in a subprocess
(memory isolation for the 1.26GB ONNX model).

Usage:
  python scripts/mms-align.py            # driver: align all sync clips, merge
  python scripts/mms-align.py worker KEY # align one clip, print JSON timings
"""
import importlib.util, json, re, subprocess, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
_spec = importlib.util.spec_from_file_location("wt", ROOT / "scripts" / "word-timings.py")
wt = importlib.util.module_from_spec(_spec); _spec.loader.exec_module(wt)

_session = None
def session():
    global _session
    if _session is None:
        import onnxruntime
        mp = Path.home() / "workspace" / "tools" / "mms-aligner.onnx"
        so = onnxruntime.SessionOptions()
        so.intra_op_num_threads = 1
        so.inter_op_num_threads = 1
        so.enable_cpu_mem_arena = False
        _session = onnxruntime.InferenceSession(str(mp), sess_options=so, providers=["CPUExecutionProvider"])
    return _session

def align_mms(ogg: Path, text: str):
    import numpy as np
    from ctc_forced_aligner import (generate_emissions, preprocess_text, get_alignments,
                                    get_spans, postprocess_results, Tokenizer, load_audio)
    wav = ogg.with_suffix(".16k.wav")
    wt.to_wav16k(ogg, wav)
    waveform = load_audio(str(wav))
    if hasattr(waveform, "numpy"): waveform = waveform.numpy()
    waveform = np.asarray(waveform, dtype=np.float32).flatten()
    emissions, stride = generate_emissions(session(), waveform)
    tokens_starred, text_starred = preprocess_text(wt.plain(text), romanize=True, language="ara")
    tokenizer = Tokenizer()
    segments, scores, blank = get_alignments(emissions, tokens_starred, tokenizer)
    spans = get_spans(tokens_starred, segments, blank)
    results = postprocess_results(text_starred, spans, stride, scores)
    wav.unlink(missing_ok=True)
    return [dict(text=r["text"], startMs=int(r["start"] * 1000), endMs=int(r["end"] * 1000),
                 score=float(r.get("score", 0.0))) for r in results]

def build_timings(key: str, text: str, ogg: Path):
    ref = wt.words_of(text)
    aligned = align_mms(ogg, text)
    matched = wt.match_words(ref, aligned)
    dur = wt.duration_ms(ogg)
    words = []
    all_ok = True
    for wi, (rw, m) in enumerate(zip(ref, matched)):
        if m is None:
            all_ok = False
            continue
        # MMS score is a summed log-probability; normalize per frame (20ms stride).
        frames = max(1.0, (m["endMs"] - m["startMs"]) / 20.0)
        import math
        conf = round(min(1.0, math.exp(m["score"] / frames)), 3) if m["score"] <= 0 else round(min(1.0, m["score"]), 3)
        status = "approved" if conf >= 0.5 else "needs_review"
        if status == "needs_review": all_ok = False
        words.append(dict(wordId=f"{key}-w{wi}", text=rw, startMs=m["startMs"], endMs=m["endMs"],
                          confidence=conf, lineIndex=0, wordIndex=wi, alignmentStatus=status))
    # expand collapsed spans (very short words) up to the next word's start
    for i, w in enumerate(words):
        if w["endMs"] <= w["startMs"]:
            nxt = words[i + 1]["startMs"] if i + 1 < len(words) else dur
            w["endMs"] = min(nxt, w["startMs"] + 120)
            if w["endMs"] <= w["startMs"]:
                w["alignmentStatus"] = "needs_review"; all_ok = False
    for i in range(1, len(words)):
        if words[i]["startMs"] < words[i - 1]["endMs"]:
            words[i]["startMs"] = words[i - 1]["endMs"]
        if words[i]["endMs"] < words[i]["startMs"]:
            words[i]["endMs"] = words[i]["startMs"] + 40
    review = "approved" if (all_ok and len(words) == len(ref)) else "needs_review"
    return dict(audioId=key, textVersion=1, durationMs=dur,
                alignmentMethod="ctc-forced-alignment-onnx-mms", alignmentVersion="ctc-forced-aligner-1.0.2",
                reviewStatus=review, words=words)

def worker(keys):
    texts = wt.sync_clip_texts()
    for key in keys:
        ogg = ROOT / "assets" / "audio" / f"{key}.ogg"
        try:
            print(json.dumps(build_timings(key, texts[key], ogg), ensure_ascii=False), flush=True)
        except Exception as e:
            print(json.dumps(dict(audioId=key, error=str(e)), ensure_ascii=False), flush=True)

def driver():
    texts = wt.sync_clip_texts()
    timings_path = ROOT / "src/audio/timings.json"
    timings = json.loads(timings_path.read_text(encoding="utf-8"))
    partial_path = ROOT / ".timing-work" / "mms-partial.json"
    done = {}
    if partial_path.exists():
        done = json.loads(partial_path.read_text(encoding="utf-8"))
    keys = sorted(texts.keys())
    stats = dict(total=len(keys), mmsApproved=0, mmsNeedsReview=0, failed=0, adopted=0)
    pending = [k for k in keys if k not in done]
    BATCH = 25
    for bstart in range(0, len(pending), BATCH):
        batch = pending[bstart:bstart + BATCH]
        r = subprocess.run([sys.executable, str(Path(__file__).resolve()), "worker", *batch],
                           capture_output=True, text=True, timeout=1800)
        got = {}
        for line in r.stdout.strip().splitlines():
            try:
                t = json.loads(line)
                if "error" not in t:
                    got[t["audioId"]] = t
            except Exception:
                pass
        for key in batch:
            if key in got:
                done[key] = got[key]
            else:
                stats["failed"] += 1
                print(f"{key}: MMS failed", flush=True)
        partial_path.write_text(json.dumps(done, ensure_ascii=False), encoding="utf-8")
        print(f"...batch {bstart // BATCH + 1}: {len(done)}/{len(keys)} aligned", flush=True)
    for idx, key in enumerate(keys):
        if key not in done:
            continue
        t = done[key]
        if t["reviewStatus"] == "approved":
            stats["mmsApproved"] += 1
        else:
            stats["mmsNeedsReview"] += 1
        old = timings.get(key)
        # Adopt MMS when it approves, or when Whisper did not approve and MMS matched more words.
        if t["reviewStatus"] == "approved" or not old or (old["reviewStatus"] != "approved" and len(t["words"]) > len(old["words"])):
            timings[key] = t
            stats["adopted"] += 1
        if idx % 25 == 0:
            print(f"...{idx}/{len(keys)} {key} mms={t['reviewStatus']}", flush=True)
    partial_path.write_text(json.dumps(done, ensure_ascii=False), encoding="utf-8")
    timings_path.write_text(json.dumps(timings, ensure_ascii=False), encoding="utf-8")
    final = dict(stats)
    final["finalApproved"] = sum(1 for v in timings.values() if v["reviewStatus"] == "approved")
    final["finalClips"] = len(timings)
    final["poemApproved"] = sum(1 for k, v in timings.items() if k.startswith("poem_") and v["reviewStatus"] == "approved")
    final["poemTotal"] = sum(1 for k in timings if k.startswith("poem_"))
    (ROOT / "TIMING-MMS.json").write_text(json.dumps(final, ensure_ascii=False, indent=1), encoding="utf-8")
    print(json.dumps(final, ensure_ascii=False, indent=1))

if __name__ == "__main__":
    if len(sys.argv) > 3 and sys.argv[1] == "audit-one":
        print(json.dumps(build_timings("audit", sys.argv[3], Path(sys.argv[2])), ensure_ascii=False))
    elif len(sys.argv) > 2 and sys.argv[1] == "worker":
        worker(sys.argv[2:])
    else:
        driver()
