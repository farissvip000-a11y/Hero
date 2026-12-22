#!/usr/bin/env python3
"""Meeting 005 integration: build the lazy web audio manifests.

clips.ts (9074 require()s, 1.32MB) used to sit inside the Metro module
graph; the web export died with EMFILE (~4000 modules, 4096 fd limit)
and OOM (>4GB). Clip resolution now lives OUTSIDE Metro on web:

  docs/audio/<file>            static clip files (copied by publish-web.sh)
  docs/audio-manifest.json     {clips:[key...], files:{key:file} for the
                                non-default names, alias:{...}}  (~55KB gzip)
  docs/audio-text-manifest.json {ar:{text:key}, en:{text:key}} (~164KB gzip)

Both manifests are fetched lazily on first audio use and runtime-cached
by the service worker (never precached, never in the JS bundle). Native
(Expo) keeps using clips.ts directly via src/audio/clipSource.ts; web
uses src/audio/clipSource.web.ts.

Usage: python3 scripts/build-audio-manifest.py <out-dir>
Verifies every clip file exists under assets/audio/ and fails loudly
otherwise — a manifest pointing at a missing file is a silent button.
"""
import gzip
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CLIPS_TS = ROOT / "src" / "audio" / "clips.ts"
AUDIO_DIR = ROOT / "assets" / "audio"


def parse_clips_ts():
    src = CLIPS_TS.read_text(encoding="utf-8")
    pairs = re.findall(
        r'"([^"]+)": require\(\'\.\./\.\./assets/audio/([^\']+)\'\)', src)
    if not pairs:
        raise SystemExit("build-audio-manifest: no clip requires parsed from clips.ts")

    def grab_json(name):
        i = src.find(f"export const {name}")
        if i < 0:
            raise SystemExit(f"build-audio-manifest: {name} not found in clips.ts")
        j = src.find("=", i)
        # KEY_ALIAS ends with ';\n'; TEXT_TO_KEY is last and ends with ';\n' too.
        k = src.find(";\n", j)
        return json.loads(src[j + 1:k].strip())

    alias = grab_json("KEY_ALIAS")
    text_to_key = grab_json("TEXT_TO_KEY")
    return pairs, alias, text_to_key


def main():
    if len(sys.argv) != 2:
        raise SystemExit(__doc__)
    out = Path(sys.argv[1])
    out.mkdir(parents=True, exist_ok=True)
    pairs, alias, text_to_key = parse_clips_ts()

    missing = [f for _k, f in pairs if not (AUDIO_DIR / f).is_file()]
    if missing:
        raise SystemExit(
            f"build-audio-manifest: {len(missing)} clip files missing under "
            f"assets/audio/: {missing[:10]}")
    keys = [k for k, _f in pairs]
    if len(set(keys)) != len(keys):
        raise SystemExit("build-audio-manifest: duplicate clip keys in clips.ts")
    # Default file name is <key>.ogg; only exceptions (Quran .mp3) listed.
    files = {k: f for k, f in pairs if f != f"{k}.ogg"}
    # Every text->key target and alias target must resolve to a real clip.
    keyset = set(keys)
    bad_text = [v for lang in text_to_key.values() for v in lang.values()
                if v not in keyset]
    bad_alias = [v for v in alias.values() if v not in keyset]
    if bad_text or bad_alias:
        raise SystemExit(
            f"build-audio-manifest: unresolved targets text={bad_text[:5]} "
            f"alias={bad_alias[:5]}")

    manifest = {"v": 1, "clips": keys, "files": files, "alias": alias}
    for name, obj in (("audio-manifest.json", manifest),
                      ("audio-text-manifest.json", text_to_key)):
        raw = json.dumps(obj, ensure_ascii=False,
                         separators=(",", ":")).encode("utf-8")
        (out / name).write_bytes(raw)
        print(f"{name}: {len(raw)} bytes, gzip {len(gzip.compress(raw, 9))} bytes")
    print(f"clips={len(keys)} file-exceptions={len(files)} alias={len(alias)} "
          f"text-ar={len(text_to_key.get('ar', {}))} text-en={len(text_to_key.get('en', {}))}")


if __name__ == "__main__":
    main()
