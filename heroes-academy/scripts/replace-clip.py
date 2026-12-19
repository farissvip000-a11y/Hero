#!/usr/bin/env python3
"""
Replace a single audio clip with a better recording, keeping the key system.

Usage:
  python3 scripts/replace-clip.py <key> <new-audio-file> [--dry-run]

What it does:
  1. Verifies <key> exists in src/audio/clips.ts (keys never change).
  2. Backs up the current clip to audio-backups/<key>.<timestamp>.ogg.
  3. Converts the new file to opus 12kbps mono 24kHz with ffmpeg
     (same encoding as the rest of the library). If ffmpeg is unavailable,
     copies the file as-is and prints a loud warning.
  4. Verifies the result decodes (ffprobe, when available).
  5. Sets the clip's status in src/audio/review-status.json to
     'replaced-pending-review' (a replaced clip still needs human listening).
  6. Prints the next steps.

This script never marks a clip as human-approved.
"""
import argparse
import json
import re
import shutil
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CLIPS_TS = ROOT / "src" / "audio" / "clips.ts"
AUDIO_DIR = ROOT / "assets" / "audio"
BACKUP_DIR = ROOT / "audio-backups"
REVIEW_JSON = ROOT / "src" / "audio" / "review-status.json"


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("key", help="clip key, e.g. ar_sound_02")
    ap.add_argument("new_file", help="path to the new recording (wav/mp3/ogg/…)")
    ap.add_argument("--dry-run", action="store_true",
                    help="validate and show what would happen, change nothing")
    args = ap.parse_args()

    src = CLIPS_TS.read_text(encoding="utf-8")
    clips = dict(re.findall(
        r'"([^"]+)":\s*require\(\'\.\./\.\./assets/audio/([^\']+)\'\)', src))
    if args.key not in clips:
        print(f"ERROR: key '{args.key}' not found in src/audio/clips.ts", file=sys.stderr)
        print("Keys are fixed; to add a new clip, regenerate audio (see AUDIO.md).",
              file=sys.stderr)
        return 1

    new_file = Path(args.new_file).expanduser()
    if not new_file.is_file() or new_file.stat().st_size == 0:
        print(f"ERROR: new audio file missing or empty: {new_file}", file=sys.stderr)
        return 1

    target = AUDIO_DIR / clips[args.key]
    have_ffmpeg = bool(shutil.which("ffmpeg"))
    stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    backup = BACKUP_DIR / f"{args.key}.{stamp}.ogg"

    print(f"key:     {args.key}")
    print(f"target:  {target.relative_to(ROOT)}")
    print(f"backup:  {backup.relative_to(ROOT)}")
    print(f"source:  {new_file} ({new_file.stat().st_size} bytes)")
    print(f"convert: {'ffmpeg opus 12k mono 24kHz' if have_ffmpeg else 'COPY AS-IS (ffmpeg missing!)'}")

    if args.dry_run:
        print("dry-run: nothing changed.")
        return 0

    BACKUP_DIR.mkdir(parents=True, exist_ok=True)
    if target.is_file():
        shutil.copy2(target, backup)
        print(f"backed up old clip -> {backup.relative_to(ROOT)}")
    else:
        print("WARNING: target clip did not exist; creating it fresh.")

    tmp = target.with_suffix(".tmp.ogg")
    if have_ffmpeg:
        r = subprocess.run(
            ["ffmpeg", "-y", "-v", "error", "-i", str(new_file),
             "-c:a", "libopus", "-b:a", "12k", "-ac", "1", "-ar", "24000", str(tmp)],
            capture_output=True, text=True)
        if r.returncode != 0:
            print(f"ERROR: ffmpeg conversion failed:\n{r.stderr}", file=sys.stderr)
            tmp.unlink(missing_ok=True)
            return 1
    else:
        print("WARNING: ffmpeg not found — copying the file without conversion. "
              "The app expects opus/ogg; convert manually before shipping.",
              file=sys.stderr)
        shutil.copy2(new_file, tmp)

    if shutil.which("ffprobe"):
        r = subprocess.run(
            ["ffprobe", "-v", "error", "-show_entries", "format=duration",
             "-of", "csv=p=0", str(tmp)], capture_output=True, text=True)
        if r.returncode != 0 or not r.stdout.strip():
            print("ERROR: converted clip does not decode; old clip kept.", file=sys.stderr)
            tmp.unlink(missing_ok=True)
            return 1
        print(f"new clip decodes OK (duration {r.stdout.strip()}s)")

    tmp.replace(target)

    # review status: replaced clips always need a fresh human listen
    data = {"version": 1, "statuses": {}}
    if REVIEW_JSON.is_file():
        data = json.loads(REVIEW_JSON.read_text(encoding="utf-8"))
    data.setdefault("statuses", {})[args.key] = "replaced-pending-review"
    data["updatedAt"] = datetime.now(timezone.utc).isoformat(timespec="seconds")
    REVIEW_JSON.write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding="utf-8")

    print(f"replaced {target.relative_to(ROOT)}; review status -> replaced-pending-review")
    print("next steps:")
    print("  1. python3 scripts/audio-qa.py        # re-verify the whole library")
    print("  2. Listen to the new clip in the app and check it against AUDIO-REVIEW.md")
    print("  3. If correct, set its status to 'approved' in src/audio/review-status.json")
    print(f"  4. To undo: cp {backup.relative_to(ROOT)} {target.relative_to(ROOT)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
