#!/usr/bin/env python3
"""
Meeting 005 / Team 2: individual ASR re-check of bulk-sample misses.
Bulk concatenation drops isolated single words (whisper artifact), so
each miss is re-transcribed alone, padded with silence, beam=5.
The better of (bulk, individual) heard-text is kept in the checkpoint,
then asr-verify-generated.py re-scores and upgrades converged clips.
Checkpointed per clip: src/audio/asr-recheck.json (resumable).
"""
import importlib.util
import json
import subprocess
import wave as wave_mod
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ASSETS = ROOT / "assets" / "audio"
spec = importlib.util.spec_from_file_location(
    "asr", ROOT / "scripts/asr-verify-generated.py")
asr = importlib.util.module_from_spec(spec)
spec.loader.exec_module(asr)


def main():
    import numpy as np
    from faster_whisper import WhisperModel
    report = json.loads((ROOT / "src/audio/asr-report.json").read_text(encoding="utf-8"))
    misses = [r for r in report["results"] if not r["converged"]]
    ckpt_path = ROOT / "src/audio/asr-recheck.json"
    done = json.loads(ckpt_path.read_text(encoding="utf-8")) if ckpt_path.exists() else {}
    print(f"misses={len(misses)} already-rechecked={len(done)}", flush=True)
    model = WhisperModel("small", device="cpu", compute_type="int8")
    tmp = Path("/tmp/asr-wav")
    tmp.mkdir(exist_ok=True)
    pad = np.zeros(16000, dtype=np.float32)
    for i, r in enumerate(misses):
        k = r["key"]
        if k in done:
            continue
        wav = tmp / f"{k}.wav"
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i",
                        str(ASSETS / f"{k}.ogg"), "-ar", "16000", "-ac", "1",
                        str(wav)], check=True)
        with wave_mod.open(str(wav)) as w:
            frames = w.readframes(w.getnframes())
        audio = np.frombuffer(frames, dtype=np.int16).astype(np.float32) / 32768.0
        audio = np.concatenate([pad, audio, pad])
        lang = "en" if k.startswith("gen_en") else "ar"
        segments, _ = model.transcribe(audio, language=lang, beam_size=5,
                                       temperature=0.0, vad_filter=False)
        heard = " ".join(s.text for s in segments).strip()
        done[k] = heard
        ckpt_path.write_text(json.dumps(done, ensure_ascii=False), encoding="utf-8")
        print(f"recheck {i+1}/{len(misses)} {k} sim={asr.similarity(r['text'], heard):.2f} "
              f"text={r['text'][:40]!r} heard={heard[:40]!r}", flush=True)
    # merge better heard into main checkpoint
    main_ckpt = ROOT / "src/audio/asr-checkpoint.json"
    heard_map = json.loads(main_ckpt.read_text(encoding="utf-8"))
    improved = 0
    for r in misses:
        k = r["key"]
        if k in done and asr.similarity(r["text"], done[k]) > asr.similarity(r["text"], heard_map.get(k, "")):
            heard_map[k] = done[k]
            improved += 1
    main_ckpt.write_text(json.dumps(heard_map, ensure_ascii=False), encoding="utf-8")
    print(f"merged improved={improved}; now re-run asr-verify-generated.py to re-score")


if __name__ == "__main__":
    main()
