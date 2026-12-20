#!/usr/bin/env python3
"""Quran guard — hard refusal for TTS/synthetic Quran audio.

Fariss rule (2026-12-20 19:27 CAT): Quran recitation audio must NEVER
be AI/TTS — official reciter recordings only. Every TTS generation
script in this repo calls quran_guard_refuse() before synthesizing;
Quran-tagged keys/text/categories exit nonzero. Quran audio enters the
app only as reciter recordings with source attribution
(QURAN_AUDIO_MANIFEST.json), verified by check-quran-audio.py.
"""
import re
import sys

_KEY_PAT = re.compile(r"(quran|qur_an|surah|ayah|recit|tilawa|hifz)", re.I)
_KEY_PAT_AR = re.compile(r"(قرآن|سورة|آية|تلاوة|حفظ_قرآن)")
# Opening fragments of the grade-4 Unit-1 surahs (حفظ + تلاوة): reciting
# Quranic text is blocked even under an innocuous key. A prose sentence
# merely mentioning «القرآن» is not recitation and is not blocked.
_VERSE_FRAGMENTS = [
    "والشمس وضحاها", "إذا السماء انشقت", "إذا الشمس كورت",
    "ويل للمطففين", "عبس وتولى", "عم يتساءلون", "والنازعات غرقا",
    "والمرسلات عرفا", "بسم الله الرحمن الرحيم والشمس",
    "بسم الله الرحمن الرحيم عبس", "بسم الله الرحمن الرحيم عم",
]
_DIAC = re.compile(r"[ً-ٰٟۖ-ۭـ]")


def _plain(t):
    return _DIAC.sub("", t or "").replace("ٱ", "ا").replace("إ", "ا").replace("أ", "ا")


def quran_guard_refuse(key="", text="", category=""):
    """Quran guard: refuse (exit nonzero) any Quran-tagged synthesis."""
    hay_key = f"{key} {category}"
    if _KEY_PAT.search(hay_key) or _KEY_PAT_AR.search(hay_key):
        sys.exit(
            f"QURAN GUARD: refusing TTS synthesis for Quran-tagged clip "
            f"key={key!r} category={category!r} — Quran audio must be an "
            "official reciter recording (Fariss rule 19:27).")
    plain = _plain(text)
    for frag in _VERSE_FRAGMENTS:
        if _plain(frag) in plain:
            sys.exit(
                f"QURAN GUARD: refusing TTS synthesis of Quranic text "
                f"(key={key!r}) — recitation requires an official reciter "
                "recording, never TTS (Fariss rule 19:27).")
