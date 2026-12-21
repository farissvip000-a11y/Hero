#!/usr/bin/env python3
"""Quran-audio guard — permanent QA check (Fariss rule, 2026-12-20 19:27 CAT).

Rule: Quran recitation audio must NEVER be synthetic/TTS — only official
reciter recordings with source attribution. This checker FAILS the build if:

  1. Any Quran-category clip (recitation of Quranic text) lacks reciter
     source metadata (reciter name + source + terms), or
  2. Any Quran-category clip is marked tts/synthetic/edge-tts/generated, or
  3. Any TTS generation script lacks a Quran guard (an explicit refusal to
     synthesize Quran-category text).

Detection of "Quran-category":
  - clip keys matching quran/surah/ayah/recit patterns (latin or arabic),
  - clip-meta / AUDIO_MANIFEST / QURAN_AUDIO_MANIFEST entries whose
    category/subject/type marks Quran recitation,
  - content JSON lessons marked as Quran memorization/recitation
    (subject/category quran, or recitation lesson types) that reference
    audio clips.

A prose sentence merely *mentioning* the word «القرآن» (e.g. a reading
lesson sentence) is NOT recitation and is reported as info only — the rule
covers reciting Quranic text, not talking about the Quran.

Exit 0 = PASS (including the expected current state: zero Quran clips).
Exit 1 = FAIL with itemized violations.
"""
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent  # heroes-academy/
SRC = ROOT / "src"
SCRIPTS = ROOT / "scripts"

KEY_PAT = re.compile(r"(quran|qur_an|surah|ayah|recit|tilawa|hifz)", re.I)
KEY_PAT_AR = re.compile(r"(قرآن|سورة|آية|تلاوة|حفظ_قرآن)")
SYNTH_PAT = re.compile(r"(tts|synthetic|edge[-_ ]?tts|generated|ai[-_ ]?voice|neural)", re.I)
# Grade-4 memorization surahs named in the rule + common surah-name tokens
# used as recitation markers when they appear as a lesson/clip category.
SURAH_NAMES = ["الشمس", "الانشقاق", "التكوير", "المطففين", "عبس", "الفاتحة",
               "الإخلاص", "الفلق", "الناس", "الكوثر", "العصر", "قريش"]

violations = []
infos = []


def load_json(p):
    try:
        return json.loads(Path(p).read_text(encoding="utf-8"))
    except Exception as e:  # unreadable manifest is itself a defect
        violations.append(f"unreadable JSON {p}: {e}")
        return None


def check_reciter_meta(where, meta):
    """meta must carry reciter + source + terms, and no synthetic marker."""
    blob = json.dumps(meta, ensure_ascii=False) if not isinstance(meta, str) else meta
    if SYNTH_PAT.search(blob):
        violations.append(f"{where}: Quran clip marked synthetic/TTS: {blob[:200]}")
        return
    if isinstance(meta, dict):
        reciter = meta.get("reciter") or meta.get("qari") or meta.get("reciterName")
        source = meta.get("source") or meta.get("sourceUrl") or meta.get("origin")
        terms = meta.get("terms") or meta.get("license") or meta.get("attribution")
        missing = [n for n, v in (("reciter", reciter), ("source", source), ("terms", terms)) if not v]
        if missing:
            violations.append(f"{where}: Quran clip missing reciter metadata: {', '.join(missing)}")
    else:
        violations.append(f"{where}: Quran clip has no reciter metadata object")


# 1) clip keys in clips.ts
clips_ts = (SRC / "audio" / "clips.ts").read_text(encoding="utf-8")
keys = re.findall(r'"([A-Za-z0-9_\-]+)":\s*require', clips_ts)
quran_keys = [k for k in keys if KEY_PAT.search(k) or KEY_PAT_AR.search(k)]
infos.append(f"clips.ts keys scanned: {len(keys)}; Quran-pattern keys: {len(quran_keys)}")

# 2) clip-meta.json
meta = load_json(SRC / "audio" / "clip-meta.json") or {}
meta_clips = meta.get("clips", meta) if isinstance(meta, dict) else {}
# Round 2: clip-meta stores clips as a LIST of {key, ...} entries; normalize
# to a key->entry dict so the reciter-metadata checks below actually run.
if isinstance(meta_clips, list):
    meta_clips = {c.get("key"): c for c in meta_clips if isinstance(c, dict) and c.get("key")}
if isinstance(meta_clips, dict):
    for k, v in meta_clips.items():
        cat = ""
        if isinstance(v, dict):
            cat = " ".join(str(v.get(f, "")) for f in ("category", "subject", "type", "kind"))
        if KEY_PAT.search(k) or KEY_PAT_AR.search(k) or KEY_PAT.search(cat) or "قرآن" in cat:
            check_reciter_meta(f"clip-meta[{k}]", v)

# 3) manifests (repo + cycle-001 evidence dir if present)
manifest_paths = [SRC / "audio" / "AUDIO_MANIFEST.json",
                  SRC / "audio" / "QURAN_AUDIO_MANIFEST.json",
                  ROOT.parent.parent.parent / "goals" / "fariss" / "hidden_files" / "cycle-001" / "AUDIO_MANIFEST.json",
                  ROOT.parent.parent.parent / "goals" / "fariss" / "hidden_files" / "cycle-001" / "QURAN_AUDIO_MANIFEST.json"]
for mp in manifest_paths:
    if not mp.exists():
        continue
    data = load_json(mp)
    entries = []
    if isinstance(data, dict):
        for field in ("clips", "entries", "items", "quranClips"):
            if isinstance(data.get(field), (list, dict)):
                entries = data[field]
                break
        else:
            entries = data
    if isinstance(entries, dict):
        entries = [{"key": k, **(v if isinstance(v, dict) else {"value": v})} for k, v in entries.items()]
    for e in entries if isinstance(entries, list) else []:
        if not isinstance(e, dict):
            continue
        k = str(e.get("key") or e.get("id") or "")
        cat = " ".join(str(e.get(f, "")) for f in ("category", "subject", "type", "kind"))
        if KEY_PAT.search(k) or KEY_PAT_AR.search(k) or KEY_PAT.search(cat) or "قرآن" in cat:
            check_reciter_meta(f"{mp.name}[{k}]", e)

# Quran-pattern clip keys with no metadata anywhere = fail
for k in quran_keys:
    if k not in (meta_clips if isinstance(meta_clips, dict) else {}):
        violations.append(f"clips.ts[{k}]: Quran clip key with no reciter metadata in clip-meta")

# 4) content JSONs: recitation lessons referencing audio
for cj in sorted((SRC / "content").glob("*.json")):
    text = cj.read_text(encoding="utf-8")
    data = load_json(cj)
    if data is None:
        continue
    blob_hits = []
    def walk(node, path=""):
        if isinstance(node, dict):
            cat = " ".join(str(node.get(f, "")) for f in ("category", "subject", "type", "kind", "lessonType"))
            if KEY_PAT.search(cat) or "قرآن" in cat or "تلاوة" in cat or "حفظ" in cat and any(s in str(node.get("title", "")) for s in SURAH_NAMES):
                blob_hits.append((path, node))
            for kk, vv in node.items():
                walk(vv, f"{path}.{kk}")
        elif isinstance(node, list):
            for i, vv in enumerate(node):
                walk(vv, f"{path}[{i}]")
    walk(data)
    for path, node in blob_hits:
        audio_ref = node.get("audio") or node.get("clipKey") or node.get("audioKey") or node.get("clips")
        if audio_ref:
            check_reciter_meta(f"{cj.name}{path}", node)
    # prose mentions = info only
    mentions = text.count("القرآن")
    if mentions:
        infos.append(f"{cj.name}: {mentions} prose mention(s) of «القرآن» (info only, not recitation)")

# 5) TTS generation scripts must carry a Quran guard
GUARD_PAT = re.compile(r"(quran|قرآن).{0,120}(guard|refus|never|forbid|skip|raise|exit|ممنوع|يرفض|حارس)", re.I | re.S)
for sp in sorted(SCRIPTS.glob("*.py")):
    stext = sp.read_text(encoding="utf-8", errors="ignore")
    if re.search(r"(import\s+edge_tts|edge_tts\.Communicate|from\s+edge_tts)", stext):
        if not GUARD_PAT.search(stext):
            violations.append(f"{sp.name}: TTS generation script lacks Quran guard")

# 6) machine-verified status discipline (bypass-rule trial playback):
#    'machine-verified' may exist ONLY on quran_* clips carrying reciter
#    metadata AND a machineVerified evidence note in clip-meta. It is
#    not human approval and must never appear on a non-Quran clip.
review = load_json(SRC / "audio" / "review-status.json")
meta_by_key = {}
_meta = load_json(SRC / "audio" / "clip-meta.json")
if isinstance(_meta, dict):
    for e in _meta.get("clips", []):
        if isinstance(e, dict) and e.get("key"):
            meta_by_key[e["key"]] = e
if isinstance(review, dict):
    for k, status in (review.get("statuses") or {}).items():
        if status != "machine-verified":
            continue
        if not k.startswith("quran_"):
            violations.append(f"review-status[{k}]: machine-verified on a non-Quran clip — forbidden")
            continue
        entry = meta_by_key.get(k)
        if not entry:
            violations.append(f"review-status[{k}]: machine-verified without clip-meta entry")
            continue
        check_reciter_meta(f"clip-meta[{k}]", entry)
        if not entry.get("machineVerified"):
            violations.append(f"clip-meta[{k}]: machine-verified without machineVerified evidence note")

print("== Quran-audio guard ==")
for i in infos:
    print(f"  [info] {i}")
if violations:
    print(f"QURAN-AUDIO CHECK: FAIL ({len(violations)} violation(s))")
    for v in violations:
        print(f"  [FAIL] {v}")
    sys.exit(1)
print("QURAN-AUDIO CHECK: PASS — zero synthetic-Quran clips; "
      f"{len(quran_keys)} Quran-pattern clip keys found")
sys.exit(0)
