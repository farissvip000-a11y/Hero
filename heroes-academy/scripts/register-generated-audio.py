#!/usr/bin/env python3
"""
Meeting 005 / Team 2 registration step (run after generate-all-audio.py):
- merges new clips into src/audio/clips.ts (CLIPS + TEXT_TO_KEY + count),
  preserving Quran reciter entries and nasheed samples untouched;
- wires the no-music melodic nasheed sample A per-verse files into
  poem_ar-u1-l1_v1..v12 (verbatim book text verified 71/71 words;
  re-encoded opus 16k for data; Fariss A/B/C choice still pending);
- adds review-status.json exceptions: every generated clip =
  "generated-pending" («مولّد آليًا — اعتماد فارس لاحقًا»);
- writes src/audio/generated-registry.json (key/text/engine/voice/
  status/label/size/lessons) and src/audio/lesson-audio-index.json
  (lesson -> clip keys + KB, for prefetch + «جاهز أوفلاين» indicator);
- regenerates clips-keys.json via scripts/build-clips-keys.py;
- prints size measurements (server MB, per-lesson KB avg/max).
Idempotent: safe to re-run.
"""
import importlib.util
import json
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ASSETS = ROOT / "assets" / "audio"
LABEL_AR = "مولّد آليًا — اعتماد فارس لاحقًا"
ANASHEED_DIR = Path.home() / "workspace" / "your_files" / "anasheed-nomusic" / "verses-A"

spec = importlib.util.spec_from_file_location(
    "gen_all", ROOT / "scripts" / "generate-all-audio.py")
gen = importlib.util.module_from_spec(spec)
spec.loader.exec_module(gen)


def main():
    worklist = json.loads((ROOT / "src/audio/generated-worklist.json").read_text(encoding="utf-8"))
    result = json.loads((ROOT / "src/audio/generated-result.json").read_text(encoding="utf-8"))
    done = result["done"]
    text_map = {}
    for k, v in result["text_map"].items():
        lang, norm = k.split("\t", 1)
        text_map[(lang, norm)] = v

    # --- anasheed melodic sample A verses -> poem keys (overwrite plain TTS)
    nasheed_keys = []
    for i in range(1, 13):
        srcf = ANASHEED_DIR / f"poem_ar-u1-l1_v{i}.ogg"
        dest = ASSETS / f"poem_ar-u1-l1_v{i}.ogg"
        if srcf.exists():
            subprocess.run(
                ["ffmpeg", "-y", "-loglevel", "error", "-i", str(srcf),
                 "-c:a", "libopus", "-b:a", "16k", "-ac", "1", "-ar", "24000",
                 str(dest)], check=True)
            nasheed_keys.append(f"poem_ar-u1-l1_v{i}")
            if f"poem_ar-u1-l1_v{i}" in done:
                done[f"poem_ar-u1-l1_v{i}"] = dest.stat().st_size
    print(f"anasheed A verses wired: {len(nasheed_keys)}")

    # --- repeated refrain verses (e.g. ar-u5-l5 v11/v12 = v5/v6 text):
    # SyncReader addresses every verse by key, so materialize the copy.
    curr_all = json.loads((ROOT / "src/content/curriculum-arabic.json").read_text(encoding="utf-8"))
    _, existing_keys, _, _ = gen.load_existing()
    verse_text_key = {}
    for u in curr_all["units"]:
        for l in u["lessons"]:
            if l.get("kind") != "poem":
                continue
            for i, v in enumerate(l["verses"], 1):
                k = f"poem_{l['id']}_v{i}"
                if k in done or k in existing_keys:
                    verse_text_key.setdefault(gen.normalize(v["plain"]), k)
    for u in curr_all["units"]:
        for l in u["lessons"]:
            if l.get("kind") != "poem":
                continue
            for i, v in enumerate(l["verses"], 1):
                k = f"poem_{l['id']}_v{i}"
                if k not in done and k not in existing_keys:
                    src_key = verse_text_key.get(gen.normalize(v["plain"]))
                    if src_key and (ASSETS / f"{src_key}.ogg").exists():
                        data = (ASSETS / f"{src_key}.ogg").read_bytes()
                        (ASSETS / f"{k}.ogg").write_bytes(data)
                        done[k] = len(data)
                        worklist[k] = {"key": k, "lang": "ar", "text": v["plain"],
                                       "texts": [v["plain"], v["diacritized"]],
                                       "synth": v["diacritized"], "rate": gen.AR_RATE,
                                       "lessons": [l["id"]],
                                       "sources": ["curriculum-arabic.json:verse-refrain-copy"]}
                        print(f"refrain copy {src_key} -> {k}")

    # --- clips.ts merge
    src, clip_keys, ttk, alias = gen.load_existing()
    new_keys = sorted(k for k in done if k not in clip_keys)
    # insert new require lines before the quran block (keep quran/nasheed tail)
    lines = src.split("\n")
    insert_at = next(i for i, l in enumerate(lines) if '"quran_091_001"' in l)
    new_lines = [f'  "{k}": require(\'../../assets/audio/{k}.ogg\'),' for k in new_keys]
    lines[insert_at:insert_at] = new_lines
    src = "\n".join(lines)
    total_keys = len(clip_keys) + len(new_keys)
    src = re.sub(r"export const CLIP_COUNT = \d+;",
                 f"export const CLIP_COUNT = {total_keys};", src)
    # TEXT_TO_KEY merge (never overwrite an existing mapping: human/older wins)
    added_map = 0
    for (lang, norm), key in text_map.items():
        if norm not in ttk[lang] and (key in done or key in clip_keys):
            ttk[lang][norm] = key
            added_map += 1
    src = re.sub(r"export const TEXT_TO_KEY[^\n]*",
                 "export const TEXT_TO_KEY: { ar: Record<string, string>; en: Record<string, string> } = "
                 + json.dumps(ttk, ensure_ascii=False) + ";", src)
    header_note = ("// Meeting 005 (Team 2): gen_* + poem verse clips generated with edge-tts "
                   "(Salma/Aria, opus 12k), status generated-pending — «مولّد آليًا — اعتماد فارس لاحقًا» "
                   "(see generated-registry.json). Quran reciter clips untouched, never TTS.")
    if "Meeting 005 (Team 2)" not in src:
        src = src.replace("export const CLIP_COUNT", header_note + "\nexport const CLIP_COUNT", 1)
    (ROOT / "src/audio/clips.ts").write_text(src, encoding="utf-8")
    print(f"clips.ts: +{len(new_keys)} keys (total {total_keys}), +{added_map} text mappings, "
          f"size {(ROOT / 'src/audio/clips.ts').stat().st_size/1024:.0f}KB")

    # --- review-status.json exceptions
    rs_path = ROOT / "src/audio/review-status.json"
    rs = json.loads(rs_path.read_text(encoding="utf-8"))
    exc = rs.get("exceptions", {})
    for k in done:
        if k not in exc:  # never downgrade quran machine-verified etc.
            exc[k] = "generated-pending"
    for k in nasheed_keys:
        if exc.get(k) not in ("machine-verified", "approved"):
            exc[k] = "generated-pending"
    rs["exceptions"] = exc
    rs["total"] = total_keys
    note_add = (" Meeting 005: generated clips carry 'generated-pending' "
                "(«مولّد آليًا — اعتماد فارس لاحقًا»); ASR-converged sampled clips may carry "
                "'machine-verified' (machine round-trip only, NOT human approval).")
    if "generated-pending" not in rs.get("note", ""):
        rs["note"] = rs.get("note", "") + note_add
    rs_path.write_text(json.dumps(rs, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"review-status: exceptions={len(exc)} total={total_keys}")

    # --- generated registry
    registry = {}
    for k, job in worklist.items():
        if k not in done:
            continue
        entry = {
            "key": k, "text": job["text"], "texts": job["texts"],
            "lang": job["lang"], "engine": "edge-tts",
            "voice": gen.AR_VOICE if job["lang"] == "ar" else gen.EN_VOICE,
            "rate": job["rate"], "codec": "opus 12kbps mono",
            "status": exc.get(k, "generated-pending"), "labelAr": LABEL_AR,
            "sizeBytes": (ASSETS / f"{k}.ogg").stat().st_size,
            "lessons": job["lessons"], "sources": job["sources"],
        }
        if k in nasheed_keys:
            entry.update({"engine": "anasheed-nomusic melodic sample A (voice-only, no music)",
                          "voice": "Salma (melodic contour)", "codec": "opus 16kbps mono",
                          "note": "verbatim book text verified 71/71 words; Fariss A/B/C choice pending"})
        registry[k] = entry
    # nasheed verses that replaced pre-existing v1-v4 (not in worklist done)
    curr = json.loads((ROOT / "src/content/curriculum-arabic.json").read_text(encoding="utf-8"))
    verses = [v for u in curr["units"] for l in u["lessons"]
              if l["id"] == "ar-u1-l1" for v in l["verses"]]
    for i, v in enumerate(verses, 1):
        k = f"poem_ar-u1-l1_v{i}"
        if k not in registry and k in nasheed_keys:
            registry[k] = {
                "key": k, "text": v["plain"], "texts": [v["plain"], v["diacritized"]],
                "lang": "ar", "engine": "anasheed-nomusic melodic sample A (voice-only, no music)",
                "voice": "Salma (melodic contour)", "rate": "melodic", "codec": "opus 16kbps mono",
                "status": exc.get(k, "generated-pending"), "labelAr": LABEL_AR,
                "sizeBytes": (ASSETS / f"{k}.ogg").stat().st_size,
                "lessons": ["ar-u1-l1"], "sources": ["curriculum-arabic.json:verse"],
                "note": "verbatim book text verified 71/71 words; Fariss A/B/C choice pending",
            }
    (ROOT / "src/audio/generated-registry.json").write_text(
        json.dumps({"labelAr": LABEL_AR, "count": len(registry), "clips": registry},
                   ensure_ascii=False), encoding="utf-8")
    print(f"generated-registry.json: {len(registry)} clips")

    # --- lesson -> clip keys index (all clips incl. pre-existing)
    h = gen.harvest_all()
    _, clip_keys2, ttk2, alias2 = gen.load_existing()
    key_size = {}
    for k in clip_keys2:
        for ext in ("ogg", "mp3"):
            f = ASSETS / f"{k}.{ext}"
            if f.exists():
                key_size[k] = f.stat().st_size
                break
    index = {}
    for lesson, textkeys in sorted(h.lesson_texts.items()):
        keys = set()
        for (lang, norm) in textkeys:
            k = ttk2[lang].get(norm)
            if k:
                keys.add(alias2.get(k, k))
        # poem verse keys by pattern
        for k in clip_keys2:
            if k.startswith(f"poem_{lesson}_"):
                keys.add(k)
        keys = sorted(keys)
        total_b = sum(key_size.get(k, 0) for k in keys)
        index[lesson] = {"keys": keys, "clipCount": len(keys),
                         "totalKB": round(total_b / 1024, 1)}
    (ROOT / "src/audio/lesson-audio-index.json").write_text(
        json.dumps({"note": "lesson -> clip keys + first-play KB (lazy runtime cache; "
                            "nothing precached). For prefetch + «جاهز أوفلاين» indicator.",
                    "lessons": index}, ensure_ascii=False), encoding="utf-8")
    kbs = [v["totalKB"] for v in index.values() if v["clipCount"]]
    print(f"lesson-audio-index: {len(index)} lessons, per-lesson KB "
          f"avg={sum(kbs)/len(kbs):.0f} max={max(kbs):.0f} "
          f"max-lesson={max(index, key=lambda l: index[l]['totalKB'])}")

    # --- clips-keys regen + totals
    subprocess.run([sys.executable, str(ROOT / "scripts/build-clips-keys.py")], check=True)
    total_audio = sum(f.stat().st_size for f in ASSETS.glob("*.ogg")) + \
        sum(f.stat().st_size for f in ASSETS.glob("*.mp3"))
    new_audio = sum((ASSETS / f"{k}.ogg").stat().st_size for k in done
                    if (ASSETS / f"{k}.ogg").exists())
    print(f"assets/audio total={total_audio/1e6:.1f}MB new-generated={new_audio/1e6:.1f}MB "
          f"files={len(list(ASSETS.glob('*.ogg')))}ogg+{len(list(ASSETS.glob('*.mp3')))}mp3")


if __name__ == "__main__":
    main()
