# -*- coding: utf-8 -*-
"""مدقّق دروس Recovery 0.1: python3 scripts/validate-recovery.py — يفشل بصوت عالٍ عند أي خطأ.

العقود الحاكمة: PRODUCT_SPEC_01 §6 · قياس الدور 13 · مراجعة الدور 8 (B1/B2/F1/F2) ·
تحقق الدور 9 (F1–F10) · قاعدة صوت القرآن (فارس) · قاعدة عدم التحريف.
يفحص src/content/recovery/lessons/*.json:
- ملف لكل درس + فهرس مطابق + skillId مسجل في skills.json
- تعليم 4 (audioKeys حقيقية + fallbackVisual) · تدريب 6 (subSkillTag + سلّم مساندة) · تغذية راجعة ونصيحة ولي أمر
- بنك ≥20 (هدف ≥30) بمجموعتين منفصلتين متوازنتين + أساسية 10 لكل اختبار · passScore 9/10
- بنود اختيارية: 4 خيارات، correctId صالح، توازن مواضع ≤40٪ (بنك وتدريب)
- بنود إنتاج: target + عقد لمس (قفل/وسم ترتيبي/تراجع) بلا خيارات وهمية
- رياضيات: أرقام مشرقية فقط في نصوص الطفل، explanationAr لكل بند، errorTag صادق آليًا، هندسة مبعثرات
- عربية: همزة الوصل ٱ نظاميًا في نصوص الطفل، تعليل مشتتات لكل سؤال بنك
- صوت: كل audioKey موجود في clips.ts و audioSource يطابق صوت المقطع الفعلي؛ قرآن = قارئ رسمي فقط
"""
import json
import math
import pathlib
import re
import sys
from collections import Counter

ROOT = pathlib.Path(__file__).resolve().parent.parent
LESSONS = ROOT / 'src' / 'content' / 'recovery' / 'lessons'
CLIPS_TS = ROOT / 'src' / 'audio' / 'clips.ts'
CLIP_META = ROOT / 'src' / 'audio' / 'clip-meta.json'
SKILLS_JSON = ROOT / 'src' / 'content' / 'skills.json'

errors: list[str] = []
warnings: list[str] = []


def err(m: str) -> None: errors.append(m)
def warn(m: str) -> None: warnings.append(m)
def chk(c: bool, m: str) -> bool:
    if not c: err(m)
    return c


# ---------------- الصوت ----------------
def load_audio_truth():
    text = CLIPS_TS.read_text(encoding='utf-8')
    clips = set(re.findall(r'"([^"]+)":\s*require\(', text))
    alias = {}
    m = re.search(r'KEY_ALIAS[^=]*=\s*(\{.*?\});', text, re.S)
    if m:
        try: alias = json.loads(m.group(1))
        except Exception:
            for k, v in re.findall(r'"([^"]+)":\s*"([^"]+)"', m.group(1)): alias[k] = v
    meta = {}
    if CLIP_META.exists():
        meta = {c['key']: c for c in json.loads(CLIP_META.read_text(encoding='utf-8')).get('clips', [])}
    return clips, alias, meta


CLIP_KEYS, KEY_ALIAS, CLIP_META_BY_KEY = load_audio_truth()
REGISTERED_SKILLS = {s.get('id') for s in json.loads(SKILLS_JSON.read_text(encoding='utf-8'))} if SKILLS_JSON.exists() else set()


def resolve_key(key):
    if key in CLIP_KEYS: return key
    t = KEY_ALIAS.get(key)
    return t if t in CLIP_KEYS else None


def clip_is_tts(key):
    r = resolve_key(key)
    if not r: return None
    voice = str(CLIP_META_BY_KEY.get(r, {}).get('voice', ''))
    return ('neural' in voice.lower() or 'tts' in voice.lower()) if voice else None


def check_audio_key(key, where):
    if key in CLIP_KEYS: return
    if resolve_key(key):
        warn(f'{where}: المفتاح «{key}» اسم مستعار يشير إلى «{resolve_key(key)}» — يُفضَّل المباشر'); return
    err(f'{where}: المفتاح الصوتي «{key}» غير موجود في clips.ts — لا تخترع مفاتيح')


AUDIO_SOURCES = ('human', 'tts', 'quran-reciter')


def is_quran_unit(unit, lesson):
    return lesson.get('subject') == 'quran' or unit.get('contentCategory') == 'quran' or 'quranText' in unit


def check_audio_source(unit, lesson, keys, where):
    if not keys: return
    source = unit.get('audioSource', lesson.get('audioSource'))
    if not chk(source in AUDIO_SOURCES, f'{where}: audioSource مطلوب حيث يوجد صوت (human/tts/quran-reciter)'): return
    if is_quran_unit(unit, lesson):
        chk(source == 'quran-reciter', f'{where}: خطوة قرآنية بمصدر «{source}» — صوت القرآن قارئ رسمي فقط')
        for k in keys:
            chk(clip_is_tts(k) is not True, f'{where}: نص قرآني مع مقطع TTS «{k}» — ممنوع')
        chk(isinstance(unit.get('quranText'), str) and bool(unit['quranText'].strip()), f'{where}: quranText مطلوب (حرفي من المصحف — الدور 8)')
        chk(isinstance(unit.get('quranRef'), str) and bool(unit['quranRef'].strip()), f'{where}: quranRef مطلوب')
    if source == 'quran-reciter':
        rec = unit.get('reciter')
        if chk(isinstance(rec, dict), f'{where}: quran-reciter يتطلب reciter'):
            chk(isinstance(rec.get('reciterAr'), str) and bool(rec['reciterAr'].strip()), f'{where}: reciter.reciterAr مطلوب')
            chk(isinstance(rec.get('sourceUrl'), str) and rec['sourceUrl'].startswith(('http://', 'https://')), f'{where}: reciter.sourceUrl مطلوب')
            chk(isinstance(rec.get('terms'), str) and bool(rec['terms'].strip()), f'{where}: reciter.terms مطلوب')
        chk(is_quran_unit(unit, lesson), f'{where}: quran-reciter لخطوة غير قرآنية')
    elif source == 'human':
        for k in keys:
            chk(clip_is_tts(k) is not True, f'{where}: أُعلن human لكن المقطع «{k}» مولّد آليًا — لا تحريف')
    elif source == 'tts':
        for k in keys:
            if clip_is_tts(k) is False:
                warn(f'{where}: أُعلن tts لكن المقطع «{k}» لا يبدو آليًا — حدّث الإعلان')


# ---------------- همزة الوصل والتشكيل ----------------
DIAC = set('ًٌٍَُِّْٰ')
WASL_STEMS = ['المسها', 'المسه', 'المس', 'اختر', 'انظر', 'ابحث', 'افتح', 'ابتسم', 'امتلأت', 'اثنان', 'اثنتان',
              'اسم', 'ابن', 'ابنة', 'امرأة', 'اقرأ', 'اكتب', 'اسمع', 'العب', 'اصنع', 'اجلس', 'اذهب', 'ارجع']
ARTICLE_PLAIN = re.compile(r'(?<![\u0621-\u064A\u0671])ا[\u064B-\u0652]?ل')


def strip_diac(s): return ''.join(c for c in s if c not in DIAC)


def check_wasl(text, where):
    if not isinstance(text, str): return
    if ARTICLE_PLAIN.search(text):
        err(f'{where}: همزة وصل مرسومة بألف عادية (الـ) — الصواب ٱ (U+0671): {text[:40]}')
    for tok in re.findall(r'[^\s«»؟.!:،؛()]+', text):
        core = strip_diac(tok)
        if tok and tok[0] == 'ا' and any(core.startswith(s) for s in WASL_STEMS):
            err(f'{where}: «{tok}» همزة وصل بألف عادية — الصواب ٱ: {text[:40]}')


def check_diacritics(text, where):
    letters = sum(1 for ch in text if '؀' <= ch <= 'ۿ' and ch not in DIAC)
    marks = sum(1 for ch in text if ch in DIAC)
    if letters == 0: return
    chk(marks >= 5 and marks / letters >= 0.25, f'{where}: نص الشرح يحتاج تشكيلًا أوضح (علامات {marks} من {letters})')


# ---------------- أرقام مشرقية ----------------
WESTERN = re.compile(r'[0-9]')
EASTERN = set('٠١٢٣٤٥٦٧٨٩')
DISPLAY_FIELDS = ('titleAr', 'objectiveAr', 'bodyAr', 'promptAr', 'labelAr', 'messageAr', 'wordAr', 'explanationAr')


def check_western(obj, where, bridge=False):
    if isinstance(obj, dict):
        b = bridge or obj.get('skillTag') == 'western-bridge' or obj.get('bridge') is True
        for k, v in obj.items():
            if k in DISPLAY_FIELDS and isinstance(v, str) and not b:
                chk(not WESTERN.search(v), f'{where}: رقم غربي في «{k}» — المشرقية ٠١٢٣٤٥٦٧٨٩ هي الأساس كما في الكتاب')
            elif k == 'items' and isinstance(v, list):
                for x in v:
                    if x is not None:
                        chk(isinstance(x, str) and bool(x) and set(x) <= EASTERN, f'{where}: عناصر التسلسل أرقام مشرقية — وُجد {x!r}')
            else:
                check_western(v, where, b)
    elif isinstance(obj, list):
        for v in obj: check_western(v, where, bridge)


def check_child_texts(obj, where):
    """همزة الوصل في كل نصوص الطفل."""
    if isinstance(obj, dict):
        for k, v in obj.items():
            if k in DISPLAY_FIELDS + ('successAr', 'retryAr', 'testNeutralAr', 'belowPassAr'):
                if isinstance(v, str): check_wasl(v, where)
                elif isinstance(v, list):
                    for x in v: check_wasl(x, where)
            else:
                check_child_texts(v, where)
    elif isinstance(obj, list):
        for v in obj: check_child_texts(v, where)


# ---------------- هندسة المبعثرات ----------------
def check_scattered_visual(vis, where):
    if not isinstance(vis, dict) or vis.get('layout') != 'scattered': return 0
    pos, count = vis.get('positions'), vis.get('count')
    if not chk(isinstance(pos, list) and isinstance(count, int) and len(pos) == count,
               f'{where}: مبعثرة تحتاج positions بعدد الأشياء ({count})'): return 1
    ok_pts = []
    for p in pos:
        if chk(isinstance(p, list) and len(p) == 2 and all(isinstance(c, (int, float)) and 0.03 <= c <= 0.97 for c in p),
               f'{where}: موضع مبعثر خارج النطاق: {p!r}'):
            ok_pts.append(p)
    for i in range(len(ok_pts)):
        for j in range(i + 1, len(ok_pts)):
            d = math.dist(ok_pts[i], ok_pts[j])
            chk(d >= 0.15, f'{where}: موضعان مبعثران متقاربان جدًا ({d:.2f}) — تداخل بصري محتمل')
    for i in range(len(ok_pts)):
        for j in range(i + 1, len(ok_pts)):
            for k in range(j + 1, len(ok_pts)):
                ys = sorted([ok_pts[i][1], ok_pts[j][1], ok_pts[k][1]])
                chk(ys[2] - ys[0] >= 0.03, f'{where}: ثلاثة عناصر مصطفّة أفقيًا في مجموعة مبعثرة')
    return 1


def walk_scattered(obj, where):
    total = 0
    if isinstance(obj, dict):
        if obj.get('kind') == 'count-objects': total += check_scattered_visual(obj, where)
        for v in obj.values(): total += walk_scattered(v, where)
    elif isinstance(obj, list):
        for v in obj: total += walk_scattered(v, where)
    return total


# ---------------- صدق errorTag (تعريفات F7) ----------------
ERROR_TAGS = {'skip-one', 'skip-two', 'stop-early', 'double-count', 'double-two', 'cardinality',
              'perception-only', 'size-trap', 'row-length-trap', 'digit-misread', 'ten-reversal',
              'repeat-previous', 'repeat-earlier', 'copy-next', 'skip-in-sequence', 'backward',
              'comparison-direction', 'overshoot'}


def opt_value(o):
    if isinstance(o.get('value'), int): return o['value']
    vis = o.get('visual') or {}
    return vis.get('count')


def check_error_tags(item, where):
    opts = item.get('options') or []
    correct = next((o for o in opts if o.get('id') == item.get('correctId')), None)
    if correct is None: return
    chk(not correct.get('errorTag'), f'{where}: الخيار الصحيح لا يحمل errorTag')
    tag = item.get('skillTag')
    cval = opt_value(correct)
    prompt = item.get('promptAr', '')
    for o in opts:
        if o.get('id') == item.get('correctId'): continue
        et = o.get('errorTag')
        if not chk(et in ERROR_TAGS, f"{where}: errorTag مفقود/غير معروف على مشتت «{o.get('id')}» ({et!r})"): continue
        v = opt_value(o)
        if v is None or cval is None: continue
        allowed = None
        if tag == 'عدّ':
            delta = v - cval
            allowed = {-1: {'skip-one'}, -2: {'stop-early'}, 1: {'double-count'}, 2: {'double-two'}}.get(delta, {'stop-early'} if delta < -2 else {'double-two'} if delta > 2 else set())
            if cval == 10 and v == 1: allowed = {'ten-reversal'}
            if et == 'cardinality': allowed = {'cardinality'}  # عدّ باللمس مكتمل: خطأ أصلية مقبول
        elif tag == 'مطابقة':
            delta = cval - v  # موجب = المجموعة المختارة أصغر من الهدف
            allowed = {1: {'double-count'}, 2: {'double-two'}, -1: {'skip-one'}, -2: {'skip-two'}}.get(delta, {'double-two'} if delta > 2 else {'skip-two'} if delta < -2 else set())
        elif tag == 'تسلسل':
            items = (item.get('visual') or {}).get('items') or []
            nums = [int(''.join(str('٠١٢٣٤٥٦٧٨٩'.index(ch)) for ch in x)) if isinstance(x, str) else None for x in items]
            gap = nums.index(None) if None in nums else -1
            prev = nums[gap - 1] if gap > 0 else None
            nxt = nums[gap + 1] if 0 <= gap < len(nums) - 1 else None
            visible_before = [x for x in nums[:gap] if x is not None]
            if v == prev: allowed = {'repeat-previous'}
            elif v == nxt: allowed = {'copy-next'}
            elif v in visible_before: allowed = {'repeat-earlier'}
            elif v == cval + 1: allowed = {'skip-in-sequence'}
            elif v == cval + 2: allowed = {'skip-two'}
            elif v < cval: allowed = {'backward'}
            else: allowed = set()
        elif tag == 'مقارنة':
            vals = [opt_value(x) for x in opts]
            ask_min = 'أقل' in strip_diac(prompt) or 'الْأَقَلّ' in prompt or 'أَقَلّ' in prompt
            opposite = max(vals) if ask_min else min(vals)
            size = (o.get('visual') or {}).get('size')
            layout = (o.get('visual') or {}).get('layout')
            if et == 'size-trap':
                allowed = {'size-trap'} if size == 'big' else set()
            elif et == 'row-length-trap':
                allowed = {'row-length-trap'} if layout == 'row' else set()
            elif v == opposite:
                allowed = {'comparison-direction', 'perception-only'}
            else:
                allowed = {'perception-only'}
        if allowed is not None:
            chk(et in allowed, f"{where}: errorTag «{et}» غير صادق لقيمة {v} مقابل صحيح {cval} (المسموح: {sorted(allowed)})")


# ---------------- بنود وأنشطة ----------------
ACTIVITY_KINDS = ('tap-target', 'match-pairs', 'count-select', 'choose-picture', 'order-sequence', 'produce-quantity')
VISUAL_KINDS = ('big-letter', 'harakat-cards', 'word-picture', 'word-complete', 'word-letters', 'dot-compare',
                'count-objects', 'ten-frame', 'numeral-groups', 'compare-groups', 'sequence', 'number-match', 'letter-compare',
                # Round 2 (Islamic Unit 1): ayah list, verbatim hadith card, word meanings
                'quran-ayahs', 'hadith-card', 'word-meanings')


def collect_image_refs(obj, refs):
    if isinstance(obj, dict):
        for k, v in obj.items():
            if k in ('imageKey', 'objectKey') and isinstance(v, str): refs.add(v)
            else: collect_image_refs(v, refs)
    elif isinstance(obj, list):
        for v in obj: collect_image_refs(v, refs)


def check_options(item, where, exact_four):
    opts = item.get('options')
    if not chk(isinstance(opts, list) and len(opts) >= 2, f'{where}: options قائمة بخيارين على الأقل'): return
    if exact_four: chk(len(opts) == 4, f'{where}: 4 خيارات موحّدة — وُجد {len(opts)}')
    ids = [o.get('id') for o in opts if isinstance(o, dict)]
    chk(len(ids) == len(opts) and len(set(ids)) == len(ids), f'{where}: معرّفات خيارات مفقودة/مكررة')
    chk(item.get('correctId') in ids, f'{where}: correctId ضمن الخيارات')
    for o in opts:
        chk(any(k in o for k in ('glyph', 'labelAr', 'value', 'imageKey', 'visual')),
            f"{where}: خيار «{o.get('id')}» بلا محتوى قابل للعرض")


def check_produce(item, where, max_target=10):
    chk('options' not in item and 'correctId' not in item, f'{where}: بند الإنتاج بلا options/correctId (لا خيارات وهمية)')
    t = item.get('target')
    chk(isinstance(t, int) and 1 <= t <= max_target, f'{where}: target بين ١ و{max_target} (numberRangeMax للدرس)')
    chk(isinstance(item.get('trayCount'), int) and item['trayCount'] >= (t or 0), f'{where}: trayCount ≥ target')
    c = item.get('produceContract') or {}
    for k in ('lockOnTap', 'ordinalTags', 'undoLast', 'doneDisabledUntilFirstTap'):
        chk(c.get(k) is True, f'{where}: produceContract.{k} يجب أن يكون true')
    chk(c.get('scoring') == 'produced==target', f'{where}: produceContract.scoring = produced==target')
    vis = item.get('visual') or {}
    chk(vis.get('interactive') == 'tap-produce' and vis.get('targetCount') == t, f'{where}: visual إنتاج مطابق للهدف')


def check_activity(item, where, teach_ids, exact_four, is_math, max_target=10):
    chk(item.get('kind') in ACTIVITY_KINDS, f"{where}: kind غير معروف «{item.get('kind')}»")
    chk(isinstance(item.get('promptAr'), str) and bool(item['promptAr'].strip()), f'{where}: promptAr مطلوب')
    chk('subSkillTag' not in item and 'itemId' not in item, f'{where}: أسماء موحدة id/skillTag فقط — الحقول القديمة مرفوضة')
    chk(isinstance(item.get('skillTag'), str) and bool(item['skillTag'].strip()), f'{where}: skillTag مطلوب')
    vis = item.get('visual')
    if vis is not None:
        chk(isinstance(vis, dict) and vis.get('kind') in VISUAL_KINDS, f'{where}: visual.kind غير معروف')
        if isinstance(vis, dict) and vis.get('kind') == 'ten-frame':
            chk(isinstance(vis.get('count'), int) and vis['count'] <= 10, f'{where}: إطار عشرة ≤١٠')
        # QA-014: visual.target is rendered (lit haraka / model letter) —
        # it must name something the renderer can actually light up.
        if isinstance(vis, dict) and vis.get('kind') == 'harakat-cards' and 'target' in vis:
            chk(vis.get('target') in (vis.get('harakat') or []),
                f"{where}: harakat-cards target «{vis.get('target')}» ليس في harakat — لا يمكن إضاءته")
        if isinstance(vis, dict) and vis.get('kind') == 'big-letter' and 'target' in vis:
            chk(isinstance(vis.get('target'), bool), f'{where}: big-letter target يجب أن يكون true/false')
    if item.get('kind') == 'produce-quantity':
        check_produce(item, where, max_target)
    elif item.get('kind') == 'match-pairs':
        # QA-012: match-pairs without ≥2 renderable pairs is a trap item
        # (empty board, child stuck forever) — it must FAIL here, never
        # fall through to the options check and pass silently.
        pairs = item.get('pairs')
        if chk(isinstance(pairs, list) and len(pairs) >= 2,
               f'{where}: match-pairs بلا أزواج صالحة (زوجان على الأقل) — بند فخّ يحبس الطفل'):
            pids = [p.get('id') for p in pairs if isinstance(p, dict)]
            chk(len(pids) == len(pairs) and len(set(pids)) == len(pids), f'{where}: معرّفات أزواج مفقودة/مكررة')
            for p in pairs:
                chk(any(k in p for k in ('glyph', 'labelAr', 'value', 'imageKey', 'emoji', 'visual')),
                    f"{where}: زوج «{p.get('id')}» بلا محتوى قابل للعرض")
    else:
        check_options(item, where, exact_four)
    if is_math:
        chk(isinstance(item.get('explanationAr'), str) and bool(item['explanationAr'].strip()),
            f'{where}: explanationAr إلزامي في رياضيات (يُعرض بعد الاختبار وفي العلاج)')
        if item.get('kind') != 'produce-quantity':
            check_error_tags(item, where)
    if teach_ids:
        sc = item.get('scaffold')
        if chk(isinstance(sc, dict), f'{where}: scaffold مطلوب (سلّم مساندة)'):
            chk(isinstance(sc.get('hintVisual'), str) and bool(sc['hintVisual'].strip()), f'{where}: scaffold.hintVisual مطلوب')
            n = len(item.get('options') or item.get('pairs') or [])
            rt = sc.get('reduceTo')
            chk(isinstance(rt, int) and not isinstance(rt, bool) and 2 <= rt <= max(2, n), f'{where}: scaffold.reduceTo ≥2 ولا يتجاوز الخيارات')
            chk(sc.get('workedExampleStep') in teach_ids, f'{where}: scaffold.workedExampleStep خطوة تعليم موجودة')
            if 'keepIds' in sc:
                ids = [o.get('id') for o in item.get('options') or []]
                chk(all(k in ids for k in sc['keepIds']) and item.get('correctId') in sc['keepIds'],
                    f'{where}: scaffold.keepIds خيارات موجودة وتشمل الصحيح')


def slot_balance(items, where, label):
    slots = Counter()
    n = 0
    for it in items:
        if isinstance(it, dict) and isinstance(it.get('options'), list):
            ids = [o.get('id') for o in it['options'] if isinstance(o, dict)]
            if it.get('correctId') in ids:
                slots[ids.index(it['correctId'])] += 1; n += 1
    if n and slots:
        worst, wn = slots.most_common(1)[0]
        chk(wn / n <= 0.40, f'{where}: موضع إجابة {label} {worst + 1} يحمل {wn}/{n} ({wn / n:.0%}) — الحد 40٪')
    return slots


# ---------------- درس ----------------
def check_lesson(lesson, fname):
    lid = lesson.get('id', '<بدون معرّف>')
    where = f'{fname} [{lid}]'
    is_math = lesson.get('subject') == 'math'
    for k in ('id', 'subject', 'titleAr', 'objectiveAr', 'skillId', 'sourceAr', 'version', 'bankVersion', 'audioSource',
              'steps', 'practice', 'assessment', 'reward', 'feedback', 'parentTipAr', 'assets'):
        chk(k in lesson, f'{where}: الحقل المطلوب «{k}» مفقود')
    chk(lesson.get('subject') in ('arabic', 'math', 'quran', 'islamic', 'science', 'english', 'ict'), f'{where}: subject غير معروف')
    chk(isinstance(lesson.get('version'), int) and lesson.get('version', 0) >= 1, f'{where}: version ≥1')
    chk(isinstance(lesson.get('bankVersion'), int) and lesson.get('bankVersion', 0) >= 1, f'{where}: bankVersion إلزامي (رقم ≥1)')
    chk('pools' not in (lesson.get('assessment') or {}) and 'core' not in (lesson.get('assessment') or {}),
        f'{where}: pools/core أسماء قديمة — المجموعات تلميحات poolHints/coreHints وسحب المحرك هو السلطة')
    # Round 2: a text-only lesson (e.g. hadith awaiting Fariss's recording) may
    # declare audioSource 'none' ONLY with an honest audioNoticeAr and zero
    # audio keys anywhere; Quran lessons can never be 'none' (reciter audio).
    text_only = lesson.get('audioSource') == 'none'
    if text_only:
        chk(lesson.get('subject') != 'quran', f'{where}: درس قرآني لا يكون صوته none — قارئ رسمي فقط')
        chk(isinstance(lesson.get('audioNoticeAr'), str) and bool(lesson['audioNoticeAr'].strip()),
            f'{where}: درس نصي يتطلب audioNoticeAr صريحًا (إشعار صادق للطفل وولي الأمر)')
    else:
        chk(lesson.get('audioSource') in AUDIO_SOURCES, f'{where}: audioSource للدرس مطلوب')
    chk(lesson.get('skillId') in REGISTERED_SKILLS, f"{where}: skillId «{lesson.get('skillId')}» غير مسجل في skills.json")
    for k in ('titleAr', 'objectiveAr', 'skillId', 'sourceAr', 'parentTipAr'):
        chk(isinstance(lesson.get(k), str) and bool(lesson[k].strip()), f'{where}: «{k}» نص غير فارغ')
    fb = lesson.get('feedback') or {}
    for k in ('successAr', 'retryAr'):
        chk(isinstance(fb.get(k), list) and bool(fb[k]), f'{where}: feedback.{k} قائمة غير فارغة')
    for k in ('testNeutralAr', 'belowPassAr'):
        chk(isinstance(fb.get(k), str) and bool(fb[k].strip()), f'{where}: feedback.{k} مطلوب')
    check_child_texts(lesson, where)
    if is_math:
        check_western(lesson, where)
        ic = lesson.get('interactionContract') or {}
        am = ic.get('assessmentMarking') or {}
        chk(am.get('tapToMark') is True and am.get('ordinalTags') is False,
            f'{where}: عقد التأشير: لمس للتأشير بلا وسوم ترتيبية في التقييم')
        chk(ic.get('tenFrameFill') == 'rtl-top-then-bottom', f'{where}: إطار العشرة يمتلئ يمينًا ليسارًا علويًا ثم سفليًا')

    steps = lesson.get('steps') or []
    chk(len(steps) == 4, f'{where}: التعليم 4 خطوات — وُجد {len(steps)}')
    teach_ids, referenced_audio = set(), set()
    for i, s in enumerate(steps):
        sw = f'{where} تعليم {i + 1}'
        if not chk(isinstance(s, dict), f'{sw}: ليست كائنًا'): continue
        chk(s.get('type') == 'teach', f"{sw}: type يجب أن يكون teach")
        chk(isinstance(s.get('id'), str) and bool(s['id'].strip()), f'{sw}: id مطلوب')
        teach_ids.add(s.get('id'))
        chk(isinstance(s.get('titleAr'), str) and bool(s['titleAr'].strip()), f'{sw}: titleAr مطلوب')
        if chk(isinstance(s.get('bodyAr'), str) and bool(s['bodyAr'].strip()), f'{sw}: bodyAr مطلوب'):
            check_diacritics(s['bodyAr'], sw)
        vis = s.get('visual')
        chk(isinstance(vis, dict) and vis.get('kind') in VISUAL_KINDS, f'{sw}: visual.kind معروف')
        fbv = s.get('fallbackVisual')
        chk(isinstance(fbv, dict) and isinstance(fbv.get('kind'), str) and bool(fbv['kind'].strip()), f'{sw}: fallbackVisual مطلوب')
        keys = s.get('audioKeys')
        if isinstance(keys, list) and bool(keys):
            for k in keys:
                check_audio_key(k, sw); referenced_audio.add(k)
            check_audio_source(s, lesson, keys, sw)
        else:
            # Round 2 text-only step: allowed ONLY as an explicit, noticed
            # state — never for Quran steps (reciter audio is mandatory there).
            chk(not is_quran_unit(s, lesson), f'{sw}: خطوة قرآنية بلا صوت قارئ — ممنوع')
            chk(s.get('audioStatus') == 'none', f'{sw}: خطوة بلا audioKeys تتطلب audioStatus=none صريحًا')
            notice = s.get('audioNoticeAr') or lesson.get('audioNoticeAr')
            chk(isinstance(notice, str) and bool(notice.strip()), f'{sw}: خطوة نصية تتطلب audioNoticeAr')
        # Basmala independent clip (Fariss 2026-12-21): a real referenced
        # audio key — must resolve and be declared like any other clip.
        bk = s.get('basmalaAudioKey')
        if bk:
            check_audio_key(bk, sw); referenced_audio.add(bk)
    chk(len(teach_ids) == len(steps), f'{where}: معرّفات تعليم مكررة')

    max_target = lesson.get('numberRangeMax', 10)
    chk(isinstance(max_target, int) and max_target >= 10, f'{where}: numberRangeMax رقم ≥10')
    practice = lesson.get('practice') or []
    chk(len(practice) == 6, f'{where}: التدريب 6 أنشطة — وُجد {len(practice)}')
    pids, practice_tags = [], set()
    for i, it in enumerate(practice):
        iw = f'{where} تدريب {i + 1}'
        if not chk(isinstance(it, dict), f'{iw}: ليس كائنًا'): continue
        chk(isinstance(it.get('id'), str) and bool(it['id'].strip()), f'{iw}: id مطلوب')
        pids.append(it.get('id'))
        check_activity(it, iw, teach_ids, exact_four=True, is_math=is_math, max_target=max_target)
        if isinstance(it.get('skillTag'), str): practice_tags.add(it['skillTag'])
        if 'audioKey' in it:
            check_audio_key(it['audioKey'], iw); referenced_audio.add(it['audioKey'])
            check_audio_source(it, lesson, [it['audioKey']], iw)
    chk(len(set(pids)) == len(pids), f'{where}: معرّفات تدريب مكررة')
    slot_balance(practice, where, 'تدريب')

    a = lesson.get('assessment') or {}
    chk(a.get('passScore') == 9, f'{where}: passScore = 9')
    chk(a.get('total') == 10, f'{where}: total = 10')
    chk(a.get('drawPolicy') == 'exposure-aware-engine', f'{where}: drawPolicy = exposure-aware-engine (المجموعات تلميحات)')
    bank = []
    bank_file = a.get('bankFile')
    if chk(isinstance(bank_file, str) and bool(bank_file.strip()), f'{where}: assessment.bankFile مطلوب (بنك منفصل لكل درس)'):
        bpath = LESSONS / bank_file
        if chk(bpath.exists(), f'{where}: ملف البنك {bank_file} غير موجود'):
            chk(bpath.stat().st_size <= 48000, f'{where}: ملف البنك {bpath.stat().st_size} بايت — الميزانية ≤48000')
            try:
                bdoc = json.loads(bpath.read_text(encoding='utf-8'))
                chk(bdoc.get('lessonId') == lesson.get('id'), f'{where}: bankFile.lessonId لا يطابق الدرس')
                chk(bdoc.get('bankVersion') == lesson.get('bankVersion'), f'{where}: bankVersion في ملف البنك لا يطابق الدرس')
                bank = bdoc.get('bank') or []
            except Exception as e:
                err(f'{where}: ملف البنك JSON غير صالح — {e}')
    lesson_bytes = (LESSONS / fname).stat().st_size if (LESSONS / fname).exists() else 0
    chk(lesson_bytes <= 48000, f'{where}: ملف الدرس {lesson_bytes} بايت — الميزانية ≤48000')
    if isinstance(bank_file, str) and (LESSONS / bank_file).exists():
        total_bytes = lesson_bytes + (LESSONS / bank_file).stat().st_size
        chk(total_bytes <= 48000, f'{where}: مجموع الدرس+البنك {total_bytes} بايت — الميزانية ≤48000 للدرس')
    chk(len(bank) >= 20, f'{where}: بنك ≥20 — وُجد {len(bank)}')
    if 20 <= len(bank) < 30: warn(f'{where}: البنك {len(bank)} — الهدف التشغيلي ≥30')
    item_ids, tag_by_item = [], {}
    for i, it in enumerate(bank):
        iw = f'{where} بنك {i + 1}'
        if not chk(isinstance(it, dict), f'{iw}: ليس كائنًا'): continue
        iid = it.get('id')
        chk(isinstance(iid, str) and bool(iid.strip()), f'{iw}: id مطلوب')
        item_ids.append(iid)
        check_activity(it, iw, set(), exact_four=True, is_math=is_math, max_target=max_target)
        if lesson.get('subject') == 'arabic':
            chk(isinstance(it.get('distractorNoteAr'), str) and bool(it['distractorNoteAr'].strip()),
                f'{iw}: distractorNoteAr مطلوب (تعليل المشتتات بخطأ شائع)')
        if isinstance(it.get('skillTag'), str): tag_by_item[iid] = it['skillTag']
    chk(len(set(item_ids)) == len(item_ids), f'{where}: id مكرر في البنك')
    bank_tags = set(tag_by_item.values())
    chk(practice_tags <= bank_tags, f'{where}: وسوم تدريب بلا بنك {sorted(practice_tags - bank_tags)}')
    slot_balance(bank, where, 'بنك')
    if is_math:
        produce = [it for it in bank if isinstance(it, dict) and it.get('kind') == 'produce-quantity']
        chk(len(produce) >= 4, f'{where}: بنود إنتاج في البنك {len(produce)} — يلزم ≥4')
        n_sc = walk_scattered(lesson, where)
        chk(n_sc >= 6, f'{where}: مجموعات مبعثرة {n_sc} — يلزم ≥6')
        # فخ طول الصف: مبعثرة أكبر من صفّية لا تتجاوز امتدادها الأفقي 0.85
        for it in bank:
            if not isinstance(it, dict): continue
            rows = [(o.get('visual') or {}) for o in it.get('options') or [] if (o.get('visual') or {}).get('layout') == 'row']
            scs = [(o.get('visual') or {}) for o in it.get('options') or [] if (o.get('visual') or {}).get('layout') == 'scattered']
            for sv in scs:
                for rv in rows:
                    if (sv.get('count') or 0) > (rv.get('count') or 0) and sv.get('positions'):
                        xs = [p[0] for p in sv['positions']]
                        chk(max(xs) - min(xs) <= 0.85, f"{where} {it.get('id')}: مبعثرة {sv.get('count')} تتجاوز امتداد صف {rv.get('count')} — ينهار فخ طول الصف")

    pools = a.get('poolHints') or {}
    core = a.get('coreHints') or {}
    pa, pb = pools.get('a') or [], pools.get('b') or []
    ca_list, cb_list = core.get('a') or [], core.get('b') or []
    chk(len(pa) >= 10 and len(pb) >= 10, f'{where}: كل مجموعة ≥10')
    chk(not (set(pa) & set(pb)), f'{where}: مجموعتا أ/ب متداخلتان')
    chk(set(pa) | set(pb) <= set(item_ids), f'{where}: تلميحات تشير إلى id غير موجود')
    chk(len(set(pa)) == len(pa) and len(set(pb)) == len(pb), f'{where}: id مكرر داخل تلميح مجموعة')
    chk(len(ca_list) == 10 and len(cb_list) == 10, f'{where}: الأساسية 10 لكل اختبار')
    chk(set(ca_list) <= set(pa) and set(cb_list) <= set(pb), f'{where}: الأساسية جزء من مجموعتها')
    ca, cb = Counter(tag_by_item.get(i) for i in pa), Counter(tag_by_item.get(i) for i in pb)
    cca, ccb = Counter(tag_by_item.get(i) for i in ca_list), Counter(tag_by_item.get(i) for i in cb_list)
    for tag in bank_tags:
        chk(abs(ca.get(tag, 0) - cb.get(tag, 0)) <= 1, f'{where}: الوسم «{tag}» غير متوازن بين المجموعتين ({ca.get(tag, 0)}/{cb.get(tag, 0)})')
        chk(cca.get(tag, 0) >= 2 and ccb.get(tag, 0) >= 2, f'{where}: الوسم «{tag}» ناقص في أساسية أحد الاختبارين')

    # Round 2 verbatim guards: hadith text is never shown without takhrij;
    # the basmala is a separate header, never glued into ayah 1's quranText.
    if 'hadithText' in lesson:
        chk(isinstance(lesson.get('hadithText'), str) and bool(lesson['hadithText'].strip()),
            f'{where}: hadithText نص حرفي غير فارغ')
        chk(isinstance(lesson.get('takhrijAr'), str) and bool(lesson['takhrijAr'].strip()),
            f'{where}: نص حديثي بلا تخريج معروض — التخريج إلزامي مع المتن')
    if lesson.get('subject') == 'quran':
        for s in steps:
            qt = s.get('quranText') or ''
            chk(not qt.startswith('بِسْمِ'), f'{where}: بسملة ملصقة بنص الآية — البسملة عنوان مستقل')
            # Basmala audio (Fariss decision 2026-12-21 «البسملة مقطع مستقل»):
            # ONLY the independent official-reciter clip quran_basmala, via
            # basmalaAudioKey — never inside audioKeys, never numbered among
            # the ayahs, never glued into ayah text. Header stays separate.
            chk(not any('basmala' in str(k).lower() for k in (s.get('audioKeys') or [])),
                f'{where}: مقطع البسملة داخل audioKeys — مكانه basmalaAudioKey فقط')
            bk = s.get('basmalaAudioKey')
            if bk:
                chk(bk == 'quran_basmala', f'{where}: basmalaAudioKey يجب أن يكون quran_basmala (مقطع القارئ المستقل) لا «{bk}»')
                chk(bool(s.get('basmalaAr')), f'{where}: basmalaAudioKey بلا عنوان بسملة basmalaAr')
                chk(s.get('audioSource') == 'quran-reciter' and isinstance(s.get('reciter'), dict),
                    f'{where}: صوت البسملة يتطلب مصدر قارئ رسمي + بيانات إسناد')
                ayahs = ((s.get('visual') or {}).get('ayahs') or [])
                chk(all(not str(a.get('text', '')).startswith('بِسْمِ') for a in ayahs if isinstance(a, dict)),
                    f'{where}: البسملة مرقّمة ضمن الآيات — تبقى عنوانًا مستقلًا بلا رقم')

    r = lesson.get('reward') or {}
    chk(isinstance(r.get('stars'), int) and r.get('stars', 0) >= 1, f'{where}: reward.stars ≥1')
    chk(isinstance(r.get('messageAr'), str) and bool(r['messageAr'].strip()), f'{where}: reward.messageAr مطلوب')
    assets = lesson.get('assets') or {}
    declared_audio = set(assets.get('audioKeys') or [])
    for k in declared_audio: check_audio_key(k, f'{where} assets')
    chk(referenced_audio <= declared_audio, f'{where}: صوت مستخدم غير معلن: {sorted(referenced_audio - declared_audio)}')
    if text_only:
        chk(not referenced_audio and not declared_audio,
            f'{where}: درس audioSource=none يحمل مفاتيح صوت — تناقض (إما نصي صريح أو صوت معلن)')
    refs: set[str] = set()
    collect_image_refs(lesson, refs)
    collect_image_refs(bank, refs)
    declared_images = set(assets.get('images') or [])
    chk(refs <= declared_images, f'{where}: صور مستخدمة غير معلنة: {sorted(refs - declared_images)}')
    unused = declared_images - refs
    if unused: warn(f'{where}: صور معلنة غير مستخدمة: {sorted(unused)}')


def main() -> int:
    print('مدقّق Recovery 0.1 — عقد §6 + قياس 13 + مراجعة 8 + تحقق 9 + قاعدة القرآن')
    print(f'صوت: {len(CLIP_KEYS)} مقطعًا + {len(KEY_ALIAS)} مستعارًا؛ مهارات مسجلة: {len(REGISTERED_SKILLS)}')
    index_path = LESSONS / 'index.json'
    if not chk(index_path.exists(), 'lessons/index.json مفقود'): return 1
    try:
        ids = (json.loads(index_path.read_text(encoding='utf-8')).get('lessons') or [])
    except Exception as e:
        err(f'lessons/index.json: JSON غير صالح — {e}'); ids = []
    chk(len(ids) == len(set(ids)), 'الفهرس: معرّفات مكررة')
    files = {p.stem for p in LESSONS.glob('*.json') if p.name != 'index.json' and not p.name.endswith('.bank.json')}
    chk(set(ids) == files, f'الفهرس لا يطابق الملفات: {sorted(ids)} مقابل {sorted(files)}')
    for fid in ('ar-f01', 'ma-f01'):
        chk(fid in ids, f'درس التأسيس «{fid}» مفقود')
    seen_skills = set()
    for lid in ids:
        path = LESSONS / f'{lid}.json'
        if not path.exists(): continue
        try:
            lesson = json.loads(path.read_text(encoding='utf-8'))
        except Exception as e:
            err(f'{lid}.json: JSON غير صالح — {e}'); continue
        chk(lesson.get('id') == lid, f'{lid}.json: id لا يطابق اسم الملف')
        check_lesson(lesson, f'{lid}.json')
        sk = lesson.get('skillId')
        chk(sk not in seen_skills, f'{lid}: skillId مكرر')
        seen_skills.add(sk)
    for w in warnings: print(f'تنبيه: {w}')
    if errors:
        print(f'\nفشل الفحص: {len(errors)} خطأ:')
        for e in errors: print(f'  خطأ: {e}')
        return 1
    print(f'\nنجح الفحص ✓ — {len(ids)} درسًا، {len(warnings)} تنبيهًا')
    return 0


if __name__ == '__main__':
    sys.exit(main())
