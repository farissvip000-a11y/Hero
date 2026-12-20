#!/usr/bin/env python3
"""Anasheed melodic samples for ابتهالات (ar-u1-l1): voice test + Style A/B mixes.
Run: ~/workspace/tools/tts-venv/bin/python scripts/anasheed-samples.py
Output: ~/workspace/your_files/anasheed-samples/
"""
import asyncio, importlib.util, json, math, os, re, subprocess, sys
from pathlib import Path
import numpy as np

ROOT = Path(__file__).resolve().parent.parent
OUT = Path.home() / "workspace" / "your_files" / "anasheed-samples"
WORK = Path("/tmp/anasheed")
OUT.mkdir(parents=True, exist_ok=True); WORK.mkdir(parents=True, exist_ok=True)
SR = 22050

spec = importlib.util.spec_from_file_location("ga", ROOT / "scripts" / "generate-audio.py")
ga = importlib.util.module_from_spec(spec); spec.loader.exec_module(ga)
PROXY = ga.prepare_network()

data = json.loads((ROOT / "src/content/curriculum-arabic.json").read_text(encoding="utf-8"))
lesson = next(l for u in data["units"] for l in u["lessons"] if l["id"] == "ar-u1-l1")
VERSES = lesson["verses"]
PLAIN = str.maketrans("", "", "ًٌٍَُِّْٰٕٓٔ")
def plain(t): return t.translate(PLAIN)

async def synth(text, voice, rate, pitch, out_mp3):
    # Quran guard: refuse TTS synthesis of Quranic text (Fariss 19:27)
    from quran_guard import quran_guard_refuse
    quran_guard_refuse(text=text)
    import edge_tts
    if out_mp3.exists() and out_mp3.stat().st_size > 0: return
    for attempt in range(3):
        try:
            c = edge_tts.Communicate(text, voice, rate=rate, pitch=pitch, proxy=PROXY)
            await c.save(str(out_mp3))
            if out_mp3.exists() and out_mp3.stat().st_size > 0: return
        except Exception as e:
            print("retry", voice, e)
        await asyncio.sleep(1.5 * (attempt + 1))
    raise RuntimeError(f"synth failed {voice}")

def to_wav(mp3, wav):
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", str(mp3), "-ar", str(SR), "-ac", "1", str(wav)], check=True)

def load_wav(wav):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(wav), "-f", "f32le", "-ar", str(SR), "-ac", "1", "-"],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.float32).copy()

def save_wav(x, wav):
    p = subprocess.run(["ffmpeg", "-y", "-v", "error", "-f", "f32le", "-ar", str(SR), "-ac", "1", "-i", "-", str(wav)],
                       input=x.astype(np.float32).tobytes())
    assert p.returncode == 0

def trim(x, thr=0.02):
    idx = np.where(np.abs(x) > thr)[0]
    if len(idx) == 0: return x
    a = max(0, idx[0] - int(0.05 * SR)); b = min(len(x), idx[-1] + int(0.08 * SR))
    return x[a:b]

def f0_stats(x):
    # rough autocorrelation F0 per 40ms frame
    vals = []
    frame = int(0.04 * SR); hop = int(0.02 * SR)
    for s in range(0, len(x) - frame, hop):
        seg = x[s:s + frame]
        if np.sqrt(np.mean(seg ** 2)) < 0.03: continue
        seg = seg - seg.mean()
        ac = np.correlate(seg, seg, "full")[len(seg) - 1:]
        lo, hi = int(SR / 400), int(SR / 70)
        if hi >= len(ac): continue
        lag = lo + int(np.argmax(ac[lo:hi]))
        if ac[lag] > 0.3 * ac[0] and ac[0] > 0:
            vals.append(SR / lag)
    if not vals: return (0, 0, 0)
    v = np.array(vals)
    return (float(np.median(v)), float(np.std(np.log2(v)) * 12), len(v))  # median Hz, semitone spread

# ---------------- voice test ----------------
CANDIDATES = ["ar-EG-SalmaNeural", "ar-EG-ShakirNeural", "ar-SA-ZariyahNeural", "ar-SA-HamedNeural"]
async def voice_test():
    text = VERSES[0]["diacritized"] + "، " + VERSES[2]["diacritized"]
    results = {}
    for v in CANDIDATES:
        mp3 = WORK / f"voice_{v}.mp3"
        await synth(text, v, "-15%", "+0Hz", mp3)
        wav = WORK / f"voice_{v}.wav"; to_wav(mp3, wav)
        x = trim(load_wav(wav))
        med, spread, n = f0_stats(x)
        results[v] = {"dur": round(len(x) / SR, 2), "f0_median": round(med), "f0_spread_semitones": round(spread, 2), "voiced_frames": n}
        print(v, results[v])
    (WORK / "voice-test.json").write_text(json.dumps(results, ensure_ascii=False, indent=1))
    return results

# ---------------- accompaniment ----------------
# Maqam Hijaz on D: D Eb F# G A Bb C D ; degrees -> semitone offsets from D
HIJAZ = [0, 1, 4, 5, 7, 8, 10, 12, 13, 16, 17, 19, 20, 22, 24]
BASE = 146.83  # D3
def freq(deg):
    octs, d = divmod(deg, 7)
    return BASE * 2 ** ((HIJAZ[d] + 12 * octs) / 12)

def pluck(f, dur, sr=SR):
    """Karplus-Strong oud-like pluck."""
    n = int(dur * sr)
    period = max(2, int(sr / f))
    buf = np.random.default_rng(int(f * 10)).uniform(-1, 1, period)
    out = np.zeros(n)
    idx = 0
    # simple lowpass in loop for warmth
    for i in range(n):
        cur = buf[idx]
        nxt = buf[(idx + 1) % period]
        out[i] = cur
        buf[idx] = 0.996 * 0.5 * (cur + nxt)
        idx = (idx + 1) % period
    env = np.exp(-np.linspace(0, 3.2, n))
    return (out * env).astype(np.float32)

def dum(sr=SR):
    t = np.arange(int(0.28 * sr)) / sr
    x = np.sin(2 * np.pi * (95 * np.exp(-t * 6) + 55) * t) * np.exp(-t * 14)
    return x.astype(np.float32)

def tek(sr=SR):
    rng = np.random.default_rng(7)
    t = np.arange(int(0.09 * sr)) / sr
    x = rng.uniform(-1, 1, len(t)) * np.exp(-t * 55)
    # crude bandpass via diff
    x = np.diff(np.concatenate([[0], x]))
    return (x * 0.7).astype(np.float32)

DUM, TEK = dum(), tek()
BPM = 76
BEAT = 60 / BPM
BAR = BEAT * 4

# melody phrases per verse (degree, beats) — composed hijaz phrases, refrain rises
PHRASES = [
    [(7,1),(6,0.5),(5,0.5),(4,1),(3,1),(4,1),(5,1),(4,2)],
    [(4,1),(5,0.5),(6,0.5),(7,1),(6,1),(5,1),(4,1),(3,2)],
    [(3,1),(4,1),(5,1),(7,1),(8,2),(7,2)],  # refrain
    [(7,1),(8,0.5),(7,0.5),(6,1),(5,1),(4,1),(5,1),(4,2)],
    [(4,1),(3,0.5),(4,0.5),(5,1),(6,1),(5,1),(4,1),(3,2)],
    [(3,1),(4,1),(5,1),(6,1),(7,2),(7,2)],
    [(8,1),(7,0.5),(8,0.5),(9,1),(8,1),(7,1),(6,1),(7,2)],
    [(7,1),(6,0.5),(5,0.5),(4,1),(5,1),(4,1),(3,1),(4,2)],
    [(4,1),(5,1),(6,1),(7,1),(7,2),(7,2)],
    [(7,1),(9,0.5),(8,0.5),(7,1),(8,1),(7,1),(6,1),(5,2)],
    [(5,1),(6,0.5),(7,0.5),(8,1),(7,1),(6,1),(5,1),(4,2)],
    [(4,1),(5,1),(7,1),(8,1),(7,4)],
]

def add_at(track, x, start_s, gain):
    s = int(start_s * SR); e = min(len(track), s + len(x))
    if e > s: track[s:e] += x[:e - s] * gain

def accompaniment(verse_bars, style):
    total_bars = 1 + sum(verse_bars) + 1
    track = np.zeros(int(total_bars * BAR * SR) + SR, dtype=np.float32)
    mel_gain = 0.30 if style == "A" else 0.5
    drum_gain = 0.5 if style == "A" else 0.75
    # intro: phrase 0 melody alone
    t = 0.0
    for deg, b in PHRASES[0]:
        add_at(track, pluck(freq(deg + 7), min(1.2, b * BEAT + 0.5)), t, mel_gain)
        t += b * BEAT
    bar0 = 1
    for vi, nb in enumerate(verse_bars):
        start = (bar0 + sum(verse_bars[:vi])) * BAR
        phrase = PHRASES[vi % len(PHRASES)]
        # melody: repeat phrase to fill bars, octave sparkle in style B
        t = start
        end = start + nb * BAR
        k = 0
        while t < end - 0.2:
            deg, b = phrase[k % len(phrase)]
            add_at(track, pluck(freq(deg + 7), min(1.4, b * BEAT + 0.6)), t, mel_gain)
            if style == "B":
                add_at(track, pluck(freq(deg), min(1.6, b * BEAT + 0.7)), t, mel_gain * 0.55)
            t += b * BEAT; k += 1
        # drum: wahda-ish per bar: dum . tek dum tek .
        for bar in range(nb):
            bs = start + bar * BAR
            for beat_off, kind, g in [(0, DUM, 1.0), (1, TEK, 0.55), (2, DUM, 0.8), (2.5, TEK, 0.45), (3, TEK, 0.6)]:
                add_at(track, kind, bs + beat_off * BEAT, drum_gain * g)
        # soft pad root+fifth in style B
        if style == "B":
            for bar in range(nb):
                bs = start + bar * BAR
                tt = np.arange(int(BAR * SR)) / SR
                pad = (np.sin(2 * np.pi * freq(0) * tt) + 0.6 * np.sin(2 * np.pi * freq(4) * tt)) * 0.05
                pad *= np.minimum(1, tt * 4) * np.minimum(1, (BAR - tt) * 4)
                add_at(track, pad.astype(np.float32), bs, 1.0)
    # outro
    t = (1 + sum(verse_bars)) * BAR
    for deg, b in [(7,1),(5,1),(4,1),(0,2)]:
        add_at(track, pluck(freq(deg + 7), 1.6), t, mel_gain); t += b * BEAT
    return track

def reverb(x, wet=0.18):
    y = x.copy()
    for d_ms, g in [(90, 0.5), (170, 0.32), (290, 0.2)]:
        d = int(d_ms / 1000 * SR)
        y[d:] += x[:-d] * g * wet
    return y

async def build(style, voice):
    rate = "-15%" if style == "A" else "-22%"
    voices_x = []
    for i, v in enumerate(VERSES):
        pitch = "+0Hz"
        if style == "B":
            pitch = ["+0Hz", "+2Hz", "+4Hz", "+2Hz"][i % 4]
        mp3 = WORK / f"{style}_v{i+1:02d}_{voice}.mp3"
        await synth(v["diacritized"], voice, rate, pitch, mp3)
        wav = WORK / f"{style}_v{i+1:02d}.wav"; to_wav(mp3, wav)
        x = trim(load_wav(wav))
        if style == "B":
            # gentle sung contour: pitch-shift whole verse by phrase contour semitones via ffmpeg asetrate
            semis = [0, 1, 2, 1, 0, 2, 1, 0, 2, 1, 0, 2][i % 12]
            if semis:
                f = 2 ** (semis / 12)
                raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(wav), "-af",
                                      f"asetrate={int(SR*f)},aresample={SR},atempo={1/f:.4f}",
                                      "-f", "f32le", "-ar", str(SR), "-ac", "1", "-"],
                                     capture_output=True, check=True).stdout
                x = np.frombuffer(raw, dtype=np.float32).copy()
            x = reverb(x, 0.22)
        else:
            x = reverb(x, 0.12)
        voices_x.append(x)
    bars = []
    for x in voices_x:
        dur = len(x) / SR
        bars.append(max(2, math.ceil((dur + 0.4) / BAR)))
    acc = accompaniment(bars, style)
    mix = acc.copy()
    starts = []
    for i, x in enumerate(voices_x):
        start = (1 + sum(bars[:i])) * BAR + 0.15
        starts.append(start)
        add_at(mix, x, start, 1.0)
    mix = mix[:int((1 + sum(bars) + 1) * BAR * SR)]
    peak = np.max(np.abs(mix)) or 1
    mix = mix * (0.89 / peak)
    full_wav = WORK / f"style{style}.wav"; save_wav(mix, full_wav)
    full_ogg = OUT / f"style{style}.ogg"
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", str(full_wav), "-c:a", "libopus", "-b:a", "48k", str(full_ogg)], check=True)
    vdir = OUT / f"verses-style{style}"; vdir.mkdir(exist_ok=True)
    for i, x in enumerate(voices_x):
        s = int((starts[i] - 0.15) * SR); e = int((starts[i] - 0.15 + bars[i] * BAR) * SR)
        seg = mix[s:e]
        w = WORK / f"seg{style}{i}.wav"; save_wav(seg, w)
        subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", str(w), "-c:a", "libopus", "-b:a", "48k",
                        str(vdir / f"poem_ar-u1-l1_v{i+1}.ogg")], check=True)
    meta = {"style": style, "voice": voice, "rate": rate, "bars": bars, "verse_starts_s": [round(s, 2) for s in starts],
            "total_s": round(len(mix) / SR, 1)}
    (WORK / f"style{style}-meta.json").write_text(json.dumps(meta, indent=1))
    print(meta)
    return meta

async def main():
    vt = await voice_test()
    # pick: prefer lower male warm voice for devotional chant if F0 spread healthy; else Salma
    voice_a = "ar-EG-ShakirNeural"
    voice_b = "ar-SA-ZariyahNeural"
    ma = await build("A", voice_a)
    mb = await build("B", voice_b)
    (OUT / "voice-test.json").write_text(json.dumps(vt, ensure_ascii=False, indent=1))
    print("done")

asyncio.run(main())
