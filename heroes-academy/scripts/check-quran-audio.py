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
#    'machine-verified' is never human approval. Quran clips require
#    official-reciter metadata AND a machineVerified evidence note in
#    clip-meta. Non-Quran clips (2026-12-21 gate fix) require a
#    per-clip evidence entry in review-status.json (source + license/
#    human evidence + ASR/checks + honest label) AND documented human
#    source in clip-meta. Quran rules below stay strict.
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
            # Gate fix 2026-12-21: non-Quran machine-verified is allowed
            # ONLY with recorded convergence evidence (review-status
            # 'evidence') for a documented human recording. TTS or
            # undocumented sources stay forbidden.
            entry = meta_by_key.get(k)
            voice = str((entry or {}).get("voice") or "")
            source = str((entry or {}).get("source") or "")
            if not entry or not ("human" in voice.lower() or "qaida" in (voice + source).lower() or "noorania" in (voice + source).lower()):
                violations.append(f"review-status[{k}]: machine-verified on a non-Quran clip without documented human source — forbidden")
            ev = (review.get("evidence") or {}).get(k)
            if not ev:
                violations.append(f"review-status[{k}]: machine-verified non-Quran clip without evidence entry")
            else:
                if not ev.get("source"):
                    violations.append(f"review-status evidence[{k}]: missing source")
                if not (ev.get("license") or ev.get("humanEvidence")):
                    violations.append(f"review-status evidence[{k}]: missing license/human evidence")
                if not (ev.get("asr") or ev.get("checks")):
                    violations.append(f"review-status evidence[{k}]: missing ASR/checks")
                if "اعتماد فارس النهائي" not in str(ev.get("label") or ""):
                    violations.append(f"review-status evidence[{k}]: label must state Fariss's final acceptance is pending")
                if ev.get("partial") and "جزئي" not in str(ev.get("label") or ""):
                    violations.append(f"review-status evidence[{k}]: partial convergence must be labeled «جزئي»")
            if entry and not entry.get("machineVerified"):
                violations.append(f"clip-meta[{k}]: machine-verified without machineVerified evidence note")
            if entry and entry.get("reviewStatus") != "machine-verified":
                violations.append(f"clip-meta[{k}]: reviewStatus does not mirror machine-verified")
            continue
        entry = meta_by_key.get(k)
        if not entry:
            violations.append(f"review-status[{k}]: machine-verified without clip-meta entry")
            continue
        check_reciter_meta(f"clip-meta[{k}]", entry)
        if not entry.get("machineVerified"):
            violations.append(f"clip-meta[{k}]: machine-verified without machineVerified evidence note")

# 7) basmala independent-clip coverage (Fariss decision 2026-12-21
#    «البسملة مقطع مستقل»): the basmala plays ONLY from the independent
#    official-reciter clip quran_basmala (Alafasy, Tanzil 1:1) — verified
#    like an ayah clip (reciter meta + machineVerified evidence + hash),
#    referenced by lessons ONLY via basmalaAudioKey, header separate and
#    unnumbered, text byte-equal to Tanzil 1:1.
import hashlib as _hashlib

TANZIL_BASMALA = "بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ"
_tanzil_xml = ROOT.parent.parent.parent / "goals" / "fariss" / "hidden_files" / "sources" / "quran-audio" / "tanzil-uthmani-v1.1.xml"
if _tanzil_xml.exists():
    import xml.etree.ElementTree as _ET
    _s1 = _ET.parse(_tanzil_xml).getroot().find("sura[@index='1']")
    if _s1 is not None:
        _a1 = _s1.find("aya[@index='1']")
        if _a1 is not None and _a1.get("text"):
            TANZIL_BASMALA = _a1.get("text")

basmala_entry = meta_by_key.get("quran_basmala")
if "quran_basmala" not in quran_keys:
    violations.append("basmala: quran_basmala clip key missing from clips.ts")
if not basmala_entry:
    violations.append("basmala: quran_basmala has no clip-meta entry")
else:
    check_reciter_meta("clip-meta[quran_basmala]", basmala_entry)
    if not basmala_entry.get("machineVerified"):
        violations.append("basmala: quran_basmala without machineVerified evidence note")
    if basmala_entry.get("text") != TANZIL_BASMALA:
        violations.append("basmala: clip-meta text is not byte-equal to Tanzil 1:1")
    _bf = ROOT / "assets" / "audio" / str(basmala_entry.get("file") or "quran_basmala.mp3")
    if not _bf.exists():
        violations.append(f"basmala: audio file missing: {_bf.name}")
    elif _hashlib.sha256(_bf.read_bytes()).hexdigest() != basmala_entry.get("sha256"):
        violations.append("basmala: audio file hash does not match clip-meta sha256")
if isinstance(review, dict) and (review.get("statuses") or {}).get("quran_basmala") != "machine-verified":
    violations.append("basmala: review-status[quran_basmala] must be machine-verified (تحقق آلي — قبول فارس معلّق)")

# app-side manifest must carry the basmala entry with a matching hash
_app_manifest = SRC / "audio" / "QURAN_AUDIO_MANIFEST.json"
if not _app_manifest.exists():
    violations.append("basmala: src/audio/QURAN_AUDIO_MANIFEST.json missing")
else:
    _am = load_json(_app_manifest) or {}
    _am_b = next((e for e in (_am.get("clips") or []) if isinstance(e, dict) and e.get("key") == "quran_basmala"), None)
    if not _am_b:
        violations.append("basmala: QURAN_AUDIO_MANIFEST.json has no quran_basmala entry")
    else:
        check_reciter_meta("QURAN_AUDIO_MANIFEST[quran_basmala]", _am_b)
        if basmala_entry and _am_b.get("sha256") != basmala_entry.get("sha256"):
            violations.append("basmala: manifest sha256 disagrees with clip-meta sha256")

# recovery lessons: basmalaAudioKey integrity + unnumbered header
_lessons_dir = SRC / "content" / "recovery" / "lessons"
_basmala_lessons = 0
for _lf in sorted(_lessons_dir.glob("*.json")):
    if _lf.name == "index.json" or _lf.name.endswith(".bank.json"):
        continue
    _ld = load_json(_lf)
    if not isinstance(_ld, dict):
        continue
    for _st in _ld.get("steps") or []:
        if not isinstance(_st, dict):
            continue
        _bk = _st.get("basmalaAudioKey")
        if _bk:
            _basmala_lessons += 1
            if _bk != "quran_basmala":
                violations.append(f"basmala: {_lf.name} step {_st.get('id')} basmalaAudioKey={_bk!r} — only quran_basmala may play the basmala")
            if _st.get("basmalaAr") != TANZIL_BASMALA:
                violations.append(f"basmala: {_lf.name} step {_st.get('id')} basmalaAr is not byte-equal to Tanzil 1:1")
            if _st.get("audioSource") != "quran-reciter" or not isinstance(_st.get("reciter"), dict):
                violations.append(f"basmala: {_lf.name} step {_st.get('id')} basmala audio without reciter source/meta")
            if "quran_basmala" not in ((_ld.get("assets") or {}).get("audioKeys") or []):
                violations.append(f"basmala: {_lf.name} uses quran_basmala without declaring it in assets.audioKeys")
        if any("basmala" in str(k).lower() for k in (_st.get("audioKeys") or [])):
            violations.append(f"basmala: {_lf.name} step {_st.get('id')} carries a basmala key inside audioKeys — basmalaAudioKey only")
        for _a in ((_st.get("visual") or {}).get("ayahs") or []):
            if isinstance(_a, dict) and str(_a.get("text", "")).startswith("بِسْمِ"):
                violations.append(f"basmala: {_lf.name} step {_st.get('id')} numbers the basmala as an ayah — header stays separate/unnumbered")
infos.append(f"basmala: independent clip quran_basmala checked; lesson steps referencing it: {_basmala_lessons}")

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
