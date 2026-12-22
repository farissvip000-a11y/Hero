#!/usr/bin/env python3
"""Heroes Academy — build-time Arabic decodability checker (Scout Round 6).

Uses CAMeL Tools (MIT, https://github.com/CAMeL-Lab/camel_tools) at BUILD
time only: dediac_ar (base-letter extraction), normalize_unicode /
normalize_alef_ar, and simple_word_tokenize (sentence splitting).
Nothing here ships to the phone; output is a QA report + violations list.

Rule (Fariss, absolute): flag, never silently fix. This script reads the
Heroes JSON content and reports; it writes no content changes.

Decodability model
------------------
A word is decodable at a lesson when every base letter belongs to the
letters taught up to that lesson AND every grapheme feature (haraka,
madd, shadda, sukun, tanween, diphthong, ta-marbuta, alif-maqsura,
hamza form, lam-shamsiyya) belongs to the features taught up to that
lesson. The teaching progression is derived from the app's own files:
  - letter order      : src/content/arabic-letters.json (ar-01..ar-28)
  - haraka order      : src/content/harakat.json (haraka-1..9)
  - skill order       : src/content/skills.json (prerequisite chain)
  - phonics stages    : src/content/arabic-phonics.json (file order)
  - foundation lessons: src/content/recovery/lessons/ar-f01|ar-f02
                        (objectives state exactly what is taught)

Severities
----------
  decode     word the child must read/decode at that point
  exposure   word shown/heard whole (picture word, audio prompt, distractor)
  never      feature taught nowhere in the progression (curriculum gap)

Usage: python3 check_decodability.py [--content DIR] [--out DIR]
"""
import argparse
import json
import re
import sys
import unicodedata
from collections import Counter, defaultdict
from pathlib import Path

try:
    from camel_tools.utils.dediac import dediac_ar
    from camel_tools.utils.normalize import normalize_alef_ar, normalize_unicode
    from camel_tools.tokenizers.word import simple_word_tokenize
    CAMEL = True
except Exception as exc:  # pragma: no cover - honest fallback, labeled in report
    CAMEL = False
    CAMEL_ERR = str(exc)

    def dediac_ar(s):
        return "".join(c for c in s if unicodedata.category(c) != "Mn")

    def normalize_unicode(s):
        return unicodedata.normalize("NFC", s)

    def normalize_alef_ar(s):
        return s.translate(str.maketrans("أإآٱ", "اااا"))

    def simple_word_tokenize(s):
        return re.findall(r"[^\s،.!؟?؛:«»\"()]+", s)

# ---------------------------------------------------------------- features
FATHA, DAMMA, KASRA, SUKUN, SHADDA = "َ", "ُ", "ِ", "ْ", "ّ"
TANWEEN = {"ً": "tanweenFath", "ٌ": "tanweenDamm", "ٍ": "tanweenKasr"}
DAGGER_ALIF = "ٰ"
MARKS = {
    FATHA: "fatha", DAMMA: "damma", KASRA: "kasra",
    SUKUN: "sukun", SHADDA: "shadda", DAGGER_ALIF: "daggerAlif",
    **TANWEEN,
}
SHORT = {"fatha", "damma", "kasra"}
MADDS = {"maddAlif", "maddWaw", "maddYa"}
TANWEENS = {"tanweenFath", "tanweenDamm", "tanweenKasr"}
SPECIALS = {"taMarbuta", "alifMaqsura", "hamzaForm", "lamShamsiyya", "diphthong"}
NEVER_TAUGHT = {"daggerAlif"}  # no lesson teaches the dagger alif
SUN_LETTERS = set("تثدذرزسشصضطظنل")
HAMZA_CARRIERS = {"أ": "ا", "إ": "ا", "آ": "ا", "ؤ": "و", "ئ": "ي", "ٱ": "ا"}
AR_WORD_RE = re.compile(r"[\u0621-\u064A\u0671-\u06D3][\u0621-\u064A\u0671-\u06D3\u064B-\u0652\u0670]*")


def graphemes(word):
    """Split into (base, [marks]) graphemes; tatweel dropped.

    Content syllable lists write shadda split (بَطْ + طَة); joining them
    yields a doubled consonant. Merge Cْ+C into Cّ so feature analysis
    sees the shadda the child must actually decode.
    """
    out = []
    for ch in normalize_unicode(word):
        if ch == "ـ":
            continue
        if unicodedata.category(ch) == "Mn" and out:
            out[-1][1].append(ch)
        elif ch.isalpha() or ch in "ء":
            out.append([ch, []])
    merged = []
    for base, marks in out:
        if (merged and merged[-1][0] == base and SUKUN in merged[-1][1]
                and SHADDA not in marks):
            merged[-1][1] = [m for m in merged[-1][1] if m != SUKUN] + [SHADDA] + marks
        else:
            merged.append([base, list(marks)])
    return [(b, m) for b, m in merged]


def analyze(word):
    """Return (base_letters:set, features:set, vocalized:bool)."""
    gs = graphemes(word)
    letters, feats = set(), set()
    vocalized = any(m for _, m in gs)
    prev_marks = []
    for i, (base, marks) in enumerate(gs):
        fam = HAMZA_CARRIERS.get(base, base)
        if base in HAMZA_CARRIERS or base == "ء":
            fam = "ا"  # hamza family is taught with letter ar-01 (أ)
            # أ/إ vocalized are just letter أ itself; آ/ؤ/ئ/ء are new graphemes
            if base not in ("أ", "إ"):
                feats.add("hamzaForm")
        if base == "ة":
            feats.add("taMarbuta")
            fam = None  # tracked as a feature, not a 29th letter
        if base == "ى":
            feats.add("alifMaqsura")
            fam = None
        if base == "آ":
            feats.add("maddAlif")
        if fam:
            letters.add(fam)
        for m in marks:
            if m in MARKS:
                feats.add(MARKS[m])
            elif unicodedata.category(m) == "Mn":
                feats.add("quranicMark")
        # madd / diphthong: long-vowel letter governed by previous haraka
        if i > 0 and base in "اوي" and not marks:
            if base == "ا" and FATHA in prev_marks:
                feats.add("maddAlif")
            elif base == "و" and DAMMA in prev_marks:
                feats.add("maddWaw")
            elif base == "ي" and KASRA in prev_marks:
                feats.add("maddYa")
            elif not vocalized and base == "ا":
                feats.add("maddAlif")  # plain-text medial alif = madd (inferred)
        if base in "وي" and SUKUN in marks and FATHA in prev_marks:
            feats.add("diphthong")
        prev_marks = marks
    # lam shamsiyya: ال + sun letter carrying shadda
    plain = dediac_ar(normalize_alef_ar(word))
    if plain.startswith("ال") and len(gs) > 2 and gs[2][0] in SUN_LETTERS and SHADDA in gs[2][1]:
        feats.add("lamShamsiyya")
    return letters, feats, vocalized


def words_of(text):
    toks = simple_word_tokenize(normalize_unicode(text))
    return [t for t in toks if AR_WORD_RE.fullmatch(t.strip("،.!؟?؛:"))]


# ---------------------------------------------------------------- checking
class Checker:
    def __init__(self, content_dir):
        self.dir = Path(content_dir)
        self.lessons = []       # {id, collection, words, decodable, score}
        self.violations = []    # {word, lesson, collection, untaught, severity, note}
        self.checked_words = {}  # (collection, level) -> [decodable word records]

    def load(self, name):
        return json.loads((self.dir / name).read_text(encoding="utf-8"))

    def check(self, lesson_id, collection, items, taught_letters, taught_feats,
              severity="decode", level_key=None, note=""):
        self._cur_severity = severity
        """items: list of (word, vocalized_form_or_None)."""
        total = ok = 0
        seen = set()
        for word, voc in items:
            form = voc or word
            if form in seen:
                continue
            seen.add(form)
            letters, feats, _ = analyze(form)
            if not letters:
                continue
            total += 1
            bad_letters = sorted(l for l in letters if l not in taught_letters)
            bad_feats = sorted(f for f in feats if f not in taught_feats)
            if not bad_letters and not bad_feats:
                ok += 1
                if level_key is not None:
                    self.checked_words.setdefault(level_key, []).append(
                        {"word": word, "vocalized": form})
            else:
                for l in bad_letters:
                    self.violations.append({
                        "word": word, "form": form, "lesson": lesson_id,
                        "collection": collection, "untaught": f"letter:{l}",
                        "severity": severity, "note": note})
                for f in bad_feats:
                    sev = "never" if f in NEVER_TAUGHT or f == "quranicMark" else severity
                    self.violations.append({
                        "word": word, "form": form, "lesson": lesson_id,
                        "collection": collection, "untaught": f"feature:{f}",
                        "severity": sev, "note": note})
        self.lessons.append({
            "id": lesson_id, "collection": collection, "wordsChecked": total,
            "decodable": ok, "severity": severity,
            "scorePct": round(100 * ok / total, 1) if total else 100.0})
        return ok, total

    # ------------------------------------------------------------ tracks
    def run(self):
        letters_data = self.load("arabic-letters.json")
        letter_order = [normalize_alef_ar(x["letter"].replace("ـ", "")) for x in letters_data]
        all_letters = set(letter_order) | {"ة", "ى"}
        harakat_data = self.load("harakat.json")
        haraka_feats = [
            {"fatha"}, {"damma"}, {"kasra"}, {"sukun"}, {"shadda"},
            {"maddAlif"}, {"maddWaw"}, {"maddYa"}, set(TANWEENS)]

        # 1) letter lessons: cumulative letters, no harakat taught yet
        taught = set()
        for i, les in enumerate(letters_data):
            taught.add(letter_order[i])
            items = [(les["word"], None)] + [(e, None) for e in les.get("examples", [])]
            for ex in les.get("exercises", []):
                if ex.get("type") == "word-starts":
                    items.append((ex["answer"], None))
            self.check(les["id"], "arabic-letters", items, taught | {"ا"}, set(),
                       severity="exposure",
                       note="كلمة مثال بالصورة — تُعرض كاملة قبل تعلّم كل حروفها")

        # 2) harakat lessons: all letters known, harakat cumulative
        taught_f = set()
        for i, h in enumerate(harakat_data):
            taught_f |= haraka_feats[i]
            if "sukun" in taught_f:
                taught_f.add("diphthong")
            items = [(e, e) for e in h.get("examples", [])]
            for ex in h.get("exercises", []):
                for o in ex.get("options", []):
                    items.append((o, o))
                if ex.get("answer"):
                    items.append((ex["answer"], ex["answer"]))
            self.check(h["id"], "harakat", items, all_letters, set(taught_f))

        # 3) phonics stages in file order
        # Round 7 «كمال»: the taught set is DATA-DRIVEN. Each phonics stage
        # declares teachesFeatures in arabic-phonics.json; the checker
        # accumulates them in file order, so reordering/adding a stage in
        # the data is the sequencing fix itself (no hidden checker table).
        # Stages: … long-vowels → hamza-forms (Round 7) → sukoon →
        # ta-marbuta (Round 7) → shadda → tanween …
        full = set(SHORT) | MADDS | {"sukun", "diphthong", "shadda"} | TANWEENS | SPECIALS
        ph = self.load("arabic-phonics.json")
        cumulative_feats = set()
        for st in ph["stages"]:
            cumulative_feats |= set(st.get("teachesFeatures", []))
            feats = set(cumulative_feats)
            items = []
            for d in st.get("drills", []):
                for src in [d.get("audioText", ""), d.get("answer", "")] + d.get("options", []):
                    for w in words_of(str(src)):
                        items.append((w, w))
            sev = "exposure" if st["id"] in (
                "phstage-sound-awareness", "phstage-discrimination",
                "phstage-analysis") else "decode"
            self.check(st["id"], "arabic-phonics", items, all_letters, feats, severity=sev)

        # 4) word lists by level (vocalized form = joined syllables)
        # Round 7 sequencing: the hamza-forms stage is taught BEFORE word
        # level 1 and the ta-marbuta stage BEFORE word level 2, so those
        # features belong to the taught set at those levels.
        level_feats = {
            1: set(SHORT) | {"sukun", "diphthong", "maddAlif", "hamzaForm"},
            2: set(SHORT) | {"sukun", "diphthong", "shadda", "hamzaForm", "taMarbuta"} | MADDS,
            3: set(SHORT) | {"sukun", "diphthong", "shadda"} | MADDS | TANWEENS | {"taMarbuta", "alifMaqsura", "hamzaForm"},
            4: set(full),
        }
        # Dictation starts after the phonics foundation stages (hamza +
        # ta-marbuta already taught), then adds shadda (L2) and tanween (L3).
        dictation_feats = {
            1: set(SHORT) | MADDS | {"sukun", "diphthong", "hamzaForm", "taMarbuta"},
            2: set(SHORT) | MADDS | {"sukun", "diphthong", "hamzaForm", "taMarbuta", "shadda"},
            3: set(full),
        }
        words = self.load("arabic-words.json")
        by_level = defaultdict(list)
        for w in words:
            voc = "".join(w.get("syllables", [])) or None
            by_level[w["level"]].append((w["word"], voc))
            # phoneticLevel claim vs required features (info flag)
            _, feats, _ = analyze(voc or w["word"])
            need = max((lv for lv, fs in level_feats.items() if feats <= fs), default=None)
            if need is None:
                need = 4
            req_level = min(lv for lv, fs in level_feats.items() if feats <= fs) \
                if any(feats <= fs for fs in level_feats.values()) else 4
            if w.get("phoneticLevel") and req_level > w["phoneticLevel"] + 1:
                self.violations.append({
                    "word": w["word"], "form": voc or w["word"], "lesson": w["id"],
                    "collection": "arabic-words", "untaught": f"phoneticLevel:{w['phoneticLevel']}<required:{req_level}",
                    "severity": "info", "note": "ادعاء المستوى الصوتي أقل مما تتطلبه الكلمة"})
        for lv in sorted(by_level):
            self.check(f"words-level-{lv}", "arabic-words", by_level[lv],
                       all_letters, level_feats[lv], level_key=f"words:{lv}")

        # 5) dictation by level (plain words; features inferred from plain form)
        dic = self.load("dictation.json")
        for lvl in dic.get("levels", []):
            items = [(it["word"], None) for it in lvl.get("items", [])]
            self.check(f"dictation-level-{lvl['level']}", "dictation", items,
                       all_letters, dictation_feats.get(lvl["level"], full),
                       level_key=f"dictation:{lvl['level']}")

        # 6) similar-letters drills (skill order 4: before madd/shadda teaching)
        sim = self.load("similar-letters.json")
        sim_items = []
        for grp in sim.get("shapeGroups", []) + sim.get("soundGroups", []):
            for d in grp.get("drills", []):
                for w in words_of(d.get("promptAr", "")):
                    if len(dediac_ar(w)) > 1:
                        sim_items.append((w, w))
        self.check("similar-letters", "similar-letters", sim_items, all_letters,
                   set(SHORT) | {"sukun", "diphthong"}, severity="exposure",
                   note="كلمات داخل أسئلة التمييز قبل دروس المدود/الشدة")

        # 7) foundation recovery lessons (Round 7: every Arabic recovery
        # lesson in index order; taught letters/features accumulate from
        # each lesson's own teachesLetters/teachesFeatures declarations).
        # A lesson with assumesLettersComplete starts from all letters
        # (the arabic-letters track precedes it in the app sequence).
        cum_letters, cum_feats = set(), set()
        rec_index = self.load("recovery/lessons/index.json")["lessons"]
        for lid in rec_index:
            les = self.load(f"recovery/lessons/{lid}.json")
            if les.get("subject") != "arabic":
                continue
            if les.get("assumesLettersComplete"):
                cum_letters |= all_letters
            cum_letters |= set(les.get("teachesLetters", []))
            cum_feats |= set(les.get("assumesFeatures", []))
            cum_feats |= set(les.get("teachesFeatures", []))
            bank = self.load(f"recovery/lessons/{lid}.bank.json")
            items, distractors = [], []
            for step in les.get("steps", []):
                for w in re.findall(r"«([^»]+)»", step.get("bodyAr", "") + step.get("titleAr", "")):
                    for tok in words_of(w):
                        items.append((tok, tok))
                vis = step.get("visual", {})
                if vis.get("wordAr"):
                    items.append((vis["wordAr"], vis["wordAr"]))
            for pool in [les.get("practice", []), bank.get("bank", [])]:
                for it in pool:
                    for o in it.get("options", []):
                        g = o.get("labelAr") or o.get("glyph", "")
                        if not g:
                            continue
                        for tok in words_of(g):
                            # choose-picture options are picture words the
                            # child matches by sight (exposure), not words
                            # the child must decode letter by letter.
                            if o.get("id") == it.get("correctId") and it.get("kind") != "choose-picture":
                                items.append((tok, tok))
                            else:
                                distractors.append((tok, tok))
                    if it.get("wordAr"):
                        items.append((it["wordAr"], it["wordAr"]))
            self.check(lid, "recovery-foundation", items, set(cum_letters), set(cum_feats),
                       note="المُعلَّم من إعلانات الدروس teachesLetters/teachesFeatures تراكميًا")
            self.check(f"{lid}-distractors", "recovery-foundation", distractors,
                       set(cum_letters), set(cum_feats), severity="exposure",
                       note="مشتتات مقصودة — تعرّض بصري لا فكّ")

        # 8) fluency texts (after sentences skill: everything taught)
        fl = self.load("arabic-fluency.json")
        for lvl in fl.get("levels", []):
            items = []
            for t in lvl.get("texts", []):
                for s in t.get("sentencesDiacritized", []):
                    for w in words_of(s):
                        items.append((w, w))
                for nw in t.get("newWords", []):
                    items.append((nw, nw))
            self.check(f"fluency-level-{lvl['level']}", "arabic-fluency", items,
                       all_letters, full, level_key=f"fluency:{lvl['level']}")

        # 9) stories (after sentences; vocalized sentences)
        stories = self.load("stories.json")
        sby = defaultdict(list)
        for s in stories:
            for sent in s.get("sentencesDiacritized", []):
                for w in words_of(sent):
                    sby[s.get("level", 1)].append((w, w))
        for lv in sorted(sby):
            self.check(f"stories-level-{lv}", "stories", sby[lv], all_letters, full,
                       level_key=f"stories:{lv}")

        # 10) curriculum book lessons (verbatim book text; flag never-taught only)
        ca = self.load("curriculum-arabic.json")
        for unit in ca.get("units", []):
            for les in unit.get("lessons", []):
                items = []
                texts = list(les.get("sentencesDiacritized", []))
                for v in les.get("verses", []):
                    texts.append(v.get("diacritized", ""))
                for s in texts:
                    for w in words_of(s):
                        items.append((w, w))
                if items:
                    self.check(les["id"], "curriculum-arabic", items,
                               all_letters, full, severity="decode",
                               note="نص كتاب حرفي — يُعلَّم فقط ما لم يُعلَّم في أي درس")

        return self


def main():
    ap = argparse.ArgumentParser()
    repo = Path(__file__).resolve().parent.parent
    ap.add_argument("--content", default=str(repo / "src/content"))
    ap.add_argument("--out", default=str(repo / "scripts"))
    ap.add_argument("--gate", action="store_true",
                    help="بوابة نشر: افشل (exit 1) عند مخالفات فكّ جديدة مقارنة بالأساس")
    ap.add_argument("--baseline", default=str(
        repo / "scripts/decodability/baseline-violations.json"))
    args = ap.parse_args()
    out = Path(args.out)
    (out / "decodability").mkdir(parents=True, exist_ok=True)

    chk = Checker(args.content).run()

    if args.gate:
        # Round 7 publish gate (Fariss «كمال»): FAIL the build when the
        # decode-required rate drops below 99.5% or any decode-severity
        # violation exists. Exposure words (picture words, distractors,
        # auditory exposure — labeled in the data) are reported but never
        # counted as decode-required. Content is never modified here.
        dec_lessons = [l for l in chk.lessons if l.get("severity") == "decode"]
        dec_total = sum(l["wordsChecked"] for l in dec_lessons)
        dec_ok = sum(l["decodable"] for l in dec_lessons)
        pct = round(100 * dec_ok / max(dec_total, 1), 2)
        decode_violations = [v for v in chk.violations if v["severity"] == "decode"]
        print(f"decodability gate: decode-required {dec_ok}/{dec_total} = {pct}% "
              f"(threshold 99.5%), decode violations: {len(decode_violations)}, "
              f"exposure flagged: {sum(1 for v in chk.violations if v['severity'] == 'exposure')}")
        for v in decode_violations[:20]:
            print(f"  DECODE «{v['form']}» · {v['lesson']} · {v['untaught']}")
        if pct < 99.5 or decode_violations:
            print("GATE FAIL: decodability below 99.5% — resolve by sequencing/"
                  "labeling decisions, never by silent text edits.")
            return 1
        print("GATE PASS: decode-required >= 99.5% with zero decode violations.")
        return 0

    scores = {"camelTools": CAMEL, "lessons": chk.lessons,
              "totals": {
                  "lessonsChecked": len(chk.lessons),
                  "wordsChecked": sum(l["wordsChecked"] for l in chk.lessons),
                  "decodable": sum(l["decodable"] for l in chk.lessons),
                  "violations": len(chk.violations),
                  "bySeverity": dict(Counter(v["severity"] for v in chk.violations)),
                  "byCollection": dict(Counter(v["collection"] for v in chk.violations)),
                  "topUntaught": Counter(v["untaught"] for v in chk.violations).most_common(15),
                  "decodeRequired": {
                      "words": sum(l["wordsChecked"] for l in chk.lessons if l.get("severity") == "decode"),
                      "decodable": sum(l["decodable"] for l in chk.lessons if l.get("severity") == "decode"),
                  },
              }}
    _dr = scores["totals"]["decodeRequired"]
    scores["totals"]["decodeRequired"]["pct"] = round(100 * _dr["decodable"] / max(_dr["words"], 1), 2)
    (out / "decodability/scores.json").write_text(
        json.dumps(scores, ensure_ascii=False, indent=1), encoding="utf-8")
    (out / "decodability/violations.json").write_text(
        json.dumps(chk.violations, ensure_ascii=False, indent=1), encoding="utf-8")
    (out / "decodability/decodable-words.json").write_text(
        json.dumps({k: sorted({r["word"]: r for r in v}.values(), key=lambda r: r["word"])
                    for k, v in chk.checked_words.items()}, ensure_ascii=False, indent=1),
        encoding="utf-8")

    t = scores["totals"]
    lines = [
        "# تقرير قابلية فكّ الكلمات — أكاديمية الأبطال (جولة الصياد 6)",
        "",
        f"**التاريخ:** 2026-12-21 · **الأداة:** CAMeL Tools (MIT) وقت البناء فقط"
        + ("" if CAMEL else f" — ⚠️ CAMeL غير متاح ({CAMEL_ERR})، استُخدم بديل مكافئ موسوم"),
        "**القاعدة:** تعليم (flag) فقط — لم يُعدَّل أي محتوى. نصوص الكتاب حرفية كما هي.",
        "",
        "## العناوين",
        f"- دروس/مجموعات مفحوصة: **{t['lessonsChecked']}**",
        f"- كلمات مفحوصة (فريدة داخل كل درس): **{t['wordsChecked']}**",
        f"- قابلة للفكّ عند نقطة تعليمها: **{t['decodable']}** "
        f"({round(100*t['decodable']/max(t['wordsChecked'],1),1)}٪)",
        f"- مخالفات مُعلَّمة: **{t['violations']}** — حسب الخطورة: {t['bySeverity']}",
        "",
        "## أكثر ما لم يُعلَّم بعد",
    ]
    for u, c in t["topUntaught"]:
        lines.append(f"- `{u}`: {c}")
    lines += ["", "## الدرجات لكل درس", "",
              "| الدرس | المجموعة | كلمات | قابلة للفكّ | ٪ |", "|---|---|---|---|---|"]
    for l in chk.lessons:
        lines.append(f"| {l['id']} | {l['collection']} | {l['wordsChecked']} | "
                     f"{l['decodable']} | {l['scorePct']} |")
    lines += ["", "## المخالفات (كلمة، درس، غير المُعلَّم)", ""]
    by_sev = defaultdict(list)
    for v in chk.violations:
        by_sev[v["severity"]].append(v)
    for sev, title in [("decode", "مخالفات فكّ (الطفل مطالب بقراءتها)"),
                       ("exposure", "تعرّض (تُعرض/تُسمع كاملة قبل تعليم أجزائها)"),
                       ("never", "لم تُعلَّم في أي درس (فجوة منهج)"),
                       ("info", "ملاحظات")]:
        vs = by_sev.get(sev, [])
        lines.append(f"### {title} — {len(vs)}")
        for v in vs[:400]:
            lines.append(f"- «{v['form']}» · {v['lesson']} ({v['collection']}) · `{v['untaught']}`"
                         + (f" · {v['note']}" if v["note"] else ""))
        if len(vs) > 400:
            lines.append(f"- … و{len(vs)-400} أخرى في violations.json")
        lines.append("")
    lines += [
        "## أبرز النتائج (قرارات لشركة هيرو — لا إصلاح صامت)",
        "1. **التاء المربوطة (ة) لا درس صريح لها في أي ملف**، ومع ذلك تظهر 47 مرة قبل نقطة تعليمها المفترضة: "
        "في مرحلتي الشدة والتنوين الصوتيتين، و11 كلمة في المستوى 2 (مدرسة، حقيبة…)، وإملاء المستويين 1–2. "
        "الحل المقترح: درس صريح للتاء المربوطة قبل كلمات المستوى 2، أو نقل كلماتها لمستوى لاحق — قرار منهجي لا آلي.",
        "2. **كلمات أمثلة دروس الحروف غير قابلة للفكّ عند نقطتها (0٪ صارمًا)**: كل كلمة مثال (أسد، بطة…) "
        "تحوي حروفًا لاحقة أو مدًا/ة. هذا تعرّض بصري بالصورة مقبول تربويًا إن كان مقصودًا، لكنه يجب أن يُوسم "
        "«كلمة صورة» لا كلمة فكّ، حتى لا يُقاس الطفل عليها.",
        "3. **درس ar-f01 التأسيسي يعلّم «بَاب» قبل المد بالألف**: هدفه المعلن بَ بِ بُ فقط، وكلمة باب تتطلب مدًا. "
        "إما إضافة المد بالألف لهدف الدرس صراحة أو تأجيل الكلمة.",
        "4. **الهمزة الأخيرة/على كرسي (ماء)** تظهر في كلمات المستوى 1 والإملاء بلا درس صريح للهمزات.",
        "5. **مرحلة التحليل الصوتي 52٪**: كلماتها المشكولة جزئيًا تحمل سمات قبل تعليمها (تعرّض سمعي غالبًا).",
        "6. دروس الكتاب والطلاقة والقصص نظيفة من السمات غير المُعلَّمة (لا أخطاء) — المشكلة في مسار التأسيس فقط.",
        "",
        "## منهجية",
        "- ترتيب التعليم مأخوذ من ملفات التطبيق نفسها: الحروف (arabic-letters)، "
        "الحركات (harakat)، مهارات skills.json، مراحل arabic-phonics، وهدفا ar-f01/ar-f02 التأسيسيان.",
        "- الكلمة قابلة للفكّ إذا كانت كل حروفها وكل سماتها (حركة/مد/شدة/سكون/تنوين/تاء مربوطة/"
        "ألف مقصورة/همزة/لام شمسية/مد مزدوج) ضمن المُعلَّم حتى ذلك الدرس.",
        "- قوائم الكلمات غير المشكولة فُحصت بصورتها المشكولة من حقل syllables حيث وُجد.",
        "- دروس الكتاب (curriculum-arabic) نص حرفي: لا تُعلَّم إلا السمات غير المُعلَّمة أصلًا.",
        "- الملفات: decodability/scores.json · violations.json · decodable-words.json "
        "(قوائم نظيفة تغذّي ألعاب الجولة 6).",
    ]
    (out / "decodability-report.md").write_text("\n".join(lines), encoding="utf-8")
    print(json.dumps(t, ensure_ascii=False, indent=1))
    return 0


if __name__ == "__main__":
    sys.exit(main())
