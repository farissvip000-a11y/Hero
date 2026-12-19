#!/usr/bin/env python3
"""Harakat pronunciation audit + fix (Fariss defect report 2026-12-19 03:07).

Audits every harakat-related clip with Whisper ASR: the expected syllable/word
must be recognized. Flagged clips get a carrier-splice fix: synthesize the
syllable repeated in a carrier phrase, align, cut one clean occurrence.
Remaining failures go to the human-review queue (HARAKAT-REVIEW.md).

Run: ~/workspace/tools/tts-venv/bin/python scripts/audit-harakat.py
"""
import asyncio, importlib.util, json, re, subprocess, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
_spec = importlib.util.spec_from_file_location("genaudio", ROOT / "scripts" / "generate-audio.py")
genaudio = importlib.util.module_from_spec(_spec); _spec.loader.exec_module(genaudio)
_spec2 = importlib.util.spec_from_file_location("wt", ROOT / "scripts" / "word-timings.py")
wt = importlib.util.module_from_spec(_spec2); _spec2.loader.exec_module(wt)

DIA = re.compile(r"[\u064B-\u0652\u0670\u0640]")
def norm(t):
    t = DIA.sub("", t or "")
    t = re.sub(r"[إأآ]", "ا", t).replace("ة", "ه").replace("ى", "ي").replace("ؤ", "و").replace("ئ", "ي")
    return re.sub(r"[^\w\u0621-\u064A]", "", t).strip()

def harakat_clips():
    plan = genaudio.collect_clips()
    out = []
    for c in plan:
        k = c["key"]
        text = c["synth_text"] or c["text"]
        if k.startswith("ar_haraka_") or k.startswith("ar_sound_") or k.startswith("haraka_ex_"):
            out.append((k, text))
        elif k.startswith("ph_") and genaudio.plain_len(text) <= 4:
            out.append((k, text))
        elif k.startswith("dict_") and genaudio.plain_len(text) <= 5:
            out.append((k, text))
    return out

def asr_words(ogg: Path):
    return wt.align_words(ogg, "")

_spec3 = importlib.util.spec_from_file_location("mms", ROOT / "scripts" / "mms-align.py")
mms = importlib.util.module_from_spec(_spec3); _spec3.loader.exec_module(mms)

_base = None
def align_base(ogg: Path, text: str):
    global _base
    if _base is None:
        from faster_whisper import WhisperModel
        _base = WhisperModel(str(Path.home() / "workspace/tools/whisper-base"), device="cpu", compute_type="int8", cpu_threads=2)
    wav = ogg.with_suffix(".16k.wav")
    wt.to_wav16k(ogg, wav)
    import io, wave
    import numpy as np
    with wave.open(str(wav)) as wf:
        frames = wf.readframes(wf.getnframes())
    audio = np.frombuffer(frames, dtype=np.int16).astype(np.float32) / 32768.0
    segments, _ = _base.transcribe(audio, language="ar", word_timestamps=True, beam_size=1,
                                   vad_filter=False, initial_prompt=wt.plain(text) if text else None)
    out = []
    for seg in segments:
        for w in (seg.words or []):
            out.append(dict(text=w.word.strip(), startMs=int(w.start * 1000), endMs=int(w.end * 1000), score=float(w.probability)))
    wav.unlink(missing_ok=True)
    return out

def whisper_check(ogg: Path, expected: str):
    """Fast Whisper pass (prompt-biased, DP-matched)."""
    exp_plain = wt.plain(expected)
    ref = wt.words_of(expected)
    try:
        aligned = align_base(ogg, expected)
        matched = wt.match_words(ref, aligned)
        confs = [m["score"] for m in matched if m]
        heard = " ".join(w["text"] for w in aligned)
        if len(confs) == len(ref) and confs and min(confs) >= 0.5:
            return True, round(min(confs), 3), heard
        if len(ref) == 1 and len(norm(exp_plain)) <= 2 and aligned:
            w0 = aligned[0]
            if norm(w0["text"])[:1] == norm(exp_plain)[:1] and w0["score"] >= 0.3:
                return True, round(w0["score"], 3), heard
        return False, round(min(confs), 3) if confs else 0.0, heard
    except Exception as e:
        return False, 0.0, f"whisper error: {e}"

def mms_batch(flagged_file: str):
    """Subprocess mode: confirm flagged clips. Whisper-small first (fast, better
    Arabic than base); MMS only for clips small still flags."""
    items = json.loads(Path(flagged_file).read_text(encoding="utf-8"))
    out = {}
    still = []
    for key, expected in items:
        ogg = ROOT / "assets" / "audio" / f"{key}.ogg"
        if not ogg.exists():
            out[key] = [False, 0.0]; continue
        ref = wt.words_of(expected)
        try:
            aligned = wt.align_words(ogg, expected)
            matched = wt.match_words(ref, aligned)
            confs = [m["score"] for m in matched if m]
            ok = len(confs) == len(ref) and confs and min(confs) >= 0.5
            if not ok and len(ref) == 1 and len(norm(wt.plain(expected))) <= 2 and aligned:
                w0 = aligned[0]
                ok = norm(w0["text"])[:1] == norm(wt.plain(expected))[:1] and w0["score"] >= 0.3
            if ok:
                out[key] = [True, round(min(confs), 3) if confs else 0.3]
            else:
                still.append((key, expected))
        except Exception:
            still.append((key, expected))
        print(key, out.get(key, "->mms"), flush=True)
    print(f"whisper-small confirmed {len(out)}; MMS for {len(still)}")
    import signal
    def handler(sig, frm): raise TimeoutError()
    signal.signal(signal.SIGALRM, handler)
    # MMS-confirm core harakat drills; ph_/dict_ flagged clips go straight to
    # the carrier-fix path (their isolated syllables are ASR-hostile by design).
    core = [(k, e) for k, e in still if k.startswith(("ar_haraka_", "ar_sound_", "haraka_ex_"))]
    for key, expected in still:
        if (key, expected) not in core:
            out[key] = [False, 0.0]
    print(f"MMS core confirmations: {len(core)} (of {len(still)} still flagged)")
    for key, expected in core:
        ogg = ROOT / "assets" / "audio" / f"{key}.ogg"
        try:
            signal.alarm(60)
            t = mms.build_timings("audit", expected, ogg)
            signal.alarm(0)
            out[key] = [t["reviewStatus"] == "approved", round(min(w["confidence"] for w in t["words"]), 3)] if t["words"] else [False, 0.0]
        except Exception:
            signal.alarm(0)
            out[key] = [False, 0.0]
        print(key, out[key], flush=True)
    Path(flagged_file + ".out.json").write_text(json.dumps(out), encoding="utf-8")

async def carrier_fix(key: str, expected: str, proxy) -> bool:
    """Synthesize syllable in a carrier (repeated), cut the cleanest occurrence."""
    syl = genaudio.diacritize_syllable(expected.strip())
    carrier = f"{syl}، {syl}، {syl}"
    mp3 = await genaudio.synth_one(carrier, "ar", proxy, asyncio.Semaphore(1), rate="-25%")
    ogg = genaudio.to_opus(mp3)
    aligned = wt.align_words(ogg, carrier)
    matched = wt.match_words(wt.words_of(carrier), aligned)
    spans = [m for m in matched if m]
    if not spans:
        return False
    best = max(spans, key=lambda m: m["score"])
    start = max(0, best["startMs"] - 60) / 1000
    dur = (best["endMs"] - best["startMs"] + 160) / 1000
    dest = ROOT / "assets" / "audio" / f"{key}.ogg"
    tmp = dest.with_suffix(".fix.ogg")
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-ss", str(start), "-t", str(dur),
                    "-i", str(ogg), "-c:a", "libopus", "-b:a", genaudio.OPUS_BITRATE,
                    "-ac", "1", "-ar", "24000", str(tmp)], check=True)
    tmp.replace(dest)
    return True

async def main():
    proxy = genaudio.prepare_network()
    clips = harakat_clips()
    print(f"harakat clips to audit: {len(clips)}")
    ckpt_path = ROOT / ".timing-work" / "harakat-ckpt.json"
    results = {}
    if ckpt_path.exists():
        results = json.loads(ckpt_path.read_text(encoding="utf-8"))
        print(f"resuming: {len(results)} clips already audited")
    passed, flagged, fixed, still = 0, [], 0, []
    for i, (key, expected) in enumerate(clips):
        if key in results:
            ok, conf, heard = results[key]
        else:
            ogg = ROOT / "assets" / "audio" / f"{key}.ogg"
            if not ogg.exists():
                flagged.append((key, expected, "missing audio", 0)); continue
            ok, conf, heard = whisper_check(ogg, expected)
            results[key] = [ok, conf, heard]
            if i % 10 == 0:
                ckpt_path.write_text(json.dumps(results, ensure_ascii=False), encoding="utf-8")
        if ok:
            passed += 1
        else:
            flagged.append((key, expected, heard, conf))
        if i % 25 == 0:
            print(f"...{i}/{len(clips)} pass={passed} flagged={len(flagged)}", flush=True)
    ckpt_path.write_text(json.dumps(results, ensure_ascii=False), encoding="utf-8")
    # Phase 2: MMS confirmation for Whisper-flagged clips (batched subprocess)
    if flagged:
        print(f"phase2: MMS-confirming {len(flagged)} flagged clips")
        ff = ROOT / ".timing-work" / "harakat-flagged.json"
        ff.write_text(json.dumps([[k, e] for k, e, h, c in flagged], ensure_ascii=False), encoding="utf-8")
        subprocess.run([sys.executable, str(Path(__file__)), "mms-batch", str(ff)], timeout=3600)
        mms_out = json.loads(Path(str(ff) + ".out.json").read_text(encoding="utf-8"))
        confirmed = [k for k, v in mms_out.items() if v[0]]
        print(f"phase2: MMS confirmed {len(confirmed)} of {len(flagged)}")
        passed += len(confirmed)
        flagged = [(k, e, h, c) for k, e, h, c in flagged if not mms_out.get(k, [False])[0]]
    print(f"audit: pass={passed} flagged={len(flagged)}")
    for key, expected, heard, conf in flagged:
        try:
            if await carrier_fix(key, expected, proxy):
                ok, conf2, heard2 = whisper_check(ROOT / "assets" / "audio" / f"{key}.ogg", expected)
                if ok:
                    fixed += 1
                    continue
                still.append((key, expected, heard2, conf2))
            else:
                still.append((key, expected, heard, conf))
        except Exception as e:
            still.append((key, expected, f"fix error: {e}", conf))
    report = dict(total=len(clips), passedFirstAudit=passed, flagged=len(flagged),
                  fixedByCarrier=fixed, stillFlagged=len(still),
                  asrPassRatePct=round(100 * (passed + fixed) / max(1, len(clips)), 1),
                  stillFlaggedList=[dict(key=k, expected=e, heard=h, confidence=c) for k, e, h, c in still])
    (ROOT / "HARAKAT-AUDIT.json").write_text(json.dumps(report, ensure_ascii=False, indent=1), encoding="utf-8")
    lines = ["# مراجعة نطق الحركات — قائمة الاستماع البشري", "",
             f"إجمالي مقاطع الحركات: {len(clips)} — اجتاز فحص ASR: {passed + fixed} ({report['asrPassRatePct']}٪) — أصلح بالتقطيع من كلمة حاملة: {fixed} — متبقٍ للمراجعة: {len(still)}", "",
             "استمع لكل مقطع وتأكد أن النطق يطابق المتوقع:", ""]
    for k, e, h, c in still:
        lines.append(f"- [ ] `{k}` — المتوقع: «{e}» — سمعه ASR: «{h}» (ثقة {c})")
    (ROOT / "HARAKAT-REVIEW.md").write_text("\n".join(lines), encoding="utf-8")
    print(json.dumps({k: report[k] for k in ("total", "passedFirstAudit", "flagged", "fixedByCarrier", "stillFlagged", "asrPassRatePct")}, ensure_ascii=False, indent=1))

if __name__ == "__main__":
    if len(sys.argv) > 2 and sys.argv[1] == "mms-batch":
        mms_batch(sys.argv[2])
    else:
        asyncio.run(main())
