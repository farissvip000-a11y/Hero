#!/usr/bin/env python3
"""
Meeting 005 / Team 2: regenerate ASR-failed sampled clips with adjusted
synth text (full diacritics / slower rate / glyph names / collapsed
blanks), re-check individually, keep the better version. Honest: clips
that still miss stay generated-pending.
"""
import asyncio
import hashlib
import importlib.util
import json
import subprocess
import sys
import wave as wave_mod
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ASSETS = ROOT / "assets" / "audio"
sys.path.insert(0, str(ROOT / "scripts"))
spec = importlib.util.spec_from_file_location(
    "gen_all", ROOT / "scripts/generate-all-audio.py")
gen = importlib.util.module_from_spec(spec)
spec.loader.exec_module(gen)
spec2 = importlib.util.spec_from_file_location(
    "asr", ROOT / "scripts/asr-verify-generated.py")
asr = importlib.util.module_from_spec(spec2)
spec2.loader.exec_module(asr)

# key -> (adjusted synth text, rate)
OVERRIDES = {
    "gen_ar_d65a714fd1": ("أَقْلَام", "-25%"),
    "gen_ar_491d8a1eb2": ("طِفْل", "-25%"),
    "gen_ar_837d5d8427": ("نَمْل", "-25%"),
    "gen_ar_315c8914f2": ("الشَّاشَة", "-25%"),
    "gen_ar_be167da40f": ("مَاضِي", "-25%"),
    "gen_ar_70ae10baf1": ("الصُّبْرَة", "-25%"),
    "gen_ar_d54e839f99": ("الرِّيح", "-25%"),
    "gen_ar_a7d482e877": ("الْغَد", "-25%"),
    "gen_ar_622df529cc": ("يَهْدِي", "-25%"),
    "gen_ar_c588c7afb9": ("تَعَب", "-25%"),
    "gen_ar_5fac784f8a": ("تَاء", "-25%"),
    "gen_ar_b71915605a": ("نَجْوَاكِي", "-25%"),
    "gen_ar_04a5c5d327": ("مُخَادِع", "-25%"),
    "gen_ar_dfa525ad49": ("هَمْزَة عَلَى وَاو", "-25%"),
    "gen_ar_35343b45da": ("الْغَائِب", "-25%"),
    "gen_ar_dba88790d8": ("عِنْدَ الْوَقْفِ تُنْطَقُ هَاء", "-20%"),
    "gen_ar_a9b5d8a7de": ("مَاذَا قَالَ رَسُولُ اللهِ صلى الله عليه وسلم لِلْبَائِعِ؟", "-20%"),
    "gen_ar_13c924a6ff": ("جَاءَ الطُّلَّابُ فَرَاغ يَذَاكِرُونَ", "-20%"),
    "gen_ar_48e89e4675": ("هَلْ يَقْبَلُ الْعَدَدُ مِائَة وَأَرْبَعَة وَثَلَاثُونَ الْقِسْمَةَ عَلَى خَمْسَة دُونَ بَاقٍ؟", "-20%"),
    "gen_ar_a019d67d2c": ("فِي الْعَدَدِ وَاحِد وَسَبْعِينَ كَمْ عَشْرَة؟", "-20%"),
    "gen_ar_0e024d7cd8": ("اِحْسِبْ: ثَلَاثُمِائَة وَتِسْعَة وَثَمَانُونَ فِي مِائَتَيْنِ وَتِسْعِينَ", "-20%"),
    "gen_ar_af7ba88400": ("هَلِ الْعَدَدُ اِثْنَانِ وَعِشْرُونَ أَوَّلِي؟", "-20%"),
    "gen_ar_e1f73ce3c2": ("اِحْسِبْ: تِسْعُمِائَة وَخَمْسَة وَأَرْبَعُونَ عَلَى خَمْسَة وَثَلَاثِينَ", "-20%"),
    "gen_ar_959c0355b4": ("أَيُّ كَلِمَةٍ تَبْدَأُ بِالثَّاءِ؟", "-20%"),
    "gen_ar_25b17d811e": ("الْمِسْ كَلِمَةَ هَات", "-20%"),
    "gen_en_543d67143e": ("ten", "-25%"),
    "gen_en_53988d79c4": ("Choose: two blank. Dog.", "-15%"),
    "gen_en_782ebb7748": ("Choose: blank is a cat.", "-15%"),
}


async def synth_all(proxy):
    sem = asyncio.Semaphore(6)
    out = {}
    async def run(key, synth, rate):
        lang = "en" if key.startswith("gen_en") else "ar"
        job = {"key": key, "lang": lang, "synth": synth, "rate": rate,
               "text": synth}
        mp3 = await gen.synth_one(job, proxy, sem)
        ogg = await asyncio.to_thread(gen.to_opus, mp3)
        out[key] = ogg
    await asyncio.gather(*(run(k, s, r) for k, (s, r) in OVERRIDES.items()))
    return out


def main():
    report = json.loads((ROOT / "src/audio/asr-report.json").read_text(encoding="utf-8"))
    misses = {r["key"]: r for r in report["results"] if not r["converged"]}
    todo = {k: v for k, v in OVERRIDES.items() if k in misses}
    print(f"regenerating {len(todo)} ASR failures with adjusted synth", flush=True)
    import importlib.util as iu
    spec3 = iu.spec_from_file_location("gen_audio", ROOT / "scripts/generate-audio.py")
    mod = iu.module_from_spec(spec3)
    spec3.loader.exec_module(mod)
    proxy = mod.prepare_network()
    new_oggs = asyncio.run(synth_all(proxy))

    import numpy as np
    from faster_whisper import WhisperModel
    model = WhisperModel("small", device="cpu", compute_type="int8")
    pad = np.zeros(16000, dtype=np.float32)
    kept, results = 0, []
    for key, ogg in sorted(new_oggs.items()):
        wav = Path(f"/tmp/asr-wav/{key}-new.wav")
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(ogg),
                        "-ar", "16000", "-ac", "1", str(wav)], check=True)
        with wave_mod.open(str(wav)) as w:
            frames = w.readframes(w.getnframes())
        audio = np.frombuffer(frames, dtype=np.int16).astype(np.float32) / 32768.0
        audio = np.concatenate([pad, audio, pad])
        lang = "en" if key.startswith("gen_en") else "ar"
        segments, _ = model.transcribe(audio, language=lang, beam_size=5,
                                       temperature=0.0, vad_filter=False)
        heard = " ".join(s.text for s in segments).strip()
        old_sim = misses[key]["similarity"]
        new_sim = asr.similarity(misses[key]["text"], heard)
        adopt = new_sim > old_sim
        if adopt:
            (ASSETS / f"{key}.ogg").write_bytes(ogg.read_bytes())
            kept += 1
            # update checkpoint heard so re-score reflects the kept clip
            ckpt = ROOT / "src/audio/asr-checkpoint.json"
            heard_map = json.loads(ckpt.read_text(encoding="utf-8"))
            heard_map[key] = heard
            ckpt.write_text(json.dumps(heard_map, ensure_ascii=False), encoding="utf-8")
        results.append({"key": key, "oldSim": old_sim, "newSim": round(new_sim, 3),
                        "adopted": adopt, "heard": heard})
        print(f"{key} old={old_sim} new={new_sim:.3f} adopted={adopt} heard={heard[:50]!r}",
              flush=True)
    (ROOT / "src/audio/asr-regen-report.json").write_text(
        json.dumps(results, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"adopted {kept}/{len(todo)} regenerated clips")


if __name__ == "__main__":
    main()
