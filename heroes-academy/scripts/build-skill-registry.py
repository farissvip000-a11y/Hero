# -*- coding: utf-8 -*-
"""Build src/content/skill-registry.json: every one of the 286 build-scope
curriculum skills mapped to a lesson/game or an explicit labeled gap.

Round 7 «كمال». Sources:
- curriculum matrix (copied into src/content/curriculum-matrix.json)
- recovery lessons (full-loop), curriculum-arabic/math lesson packs,
  phonics stages, english packs, games list.

The 24 formerly-unverified skills get explicit dispositions (never a
silent rewrite): 9 Arabic grammar skills verified from arb4.pdf قاعدة
sections; 4 SMILE lessons existence-verified from the book with the
Book Map function labeled unstated; 6 Arabic foundation skills labeled
app-foundation (not book lessons); 5 PE skills labeled no-pupil-book
(Fariss gate: confirm PE status at his brother's school).
"""
import json
import pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
C = ROOT / 'src' / 'content'

DISPOSITIONS = {}
for g in ['ar-gr-1', 'ar-gr-2', 'ar-gr-3', 'ar-gr-4', 'ar-gr-5', 'ar-gr-6', 'ar-gr-7', 'ar-gr-8', 'ar-gr-9']:
    DISPOSITIONS[g] = ('verified-structure',
                       'متحقق من كتاب اللغة العربية (arb4.pdf): أقسام «القاعدة» في الدروس (المذكر والمؤنث، المفرد والمثنى والجمع، الضمائر المنفصلة/المتصلة/المستتر، أسماء الإشارة، الأسماء الموصولة، الهمزة وصلًا وقطعًا ومواضعها، فعل الأمر) — فُحصت طبقة نص الكتاب 2026-12-21.')
for e, pg in [('en-6-5', 45), ('en-7-7', 55), ('en-9-5', 69), ('en-12-7', 95)]:
    DISPOSITIONS[e] = ('labeled-bookmap-unstated',
                       f'وجود الدرس متحقق من كتاب SMILE Pupil\'s Book 2 (ص{pg}، structures.json verified_from_book)؛ وظيفته غير مذكورة في Book Map — موسومة بذلك دائمًا ولا تُخترع وظيفة.')
for f in ['ar-f01', 'ar-f02', 'ar-f03', 'ar-f04', 'ar-f05', 'ar-f06']:
    DISPOSITIONS[f] = ('labeled-app-foundation',
                       'مهارة تأسيس تطبيقية قبل-منهجية (قراءة وكتابة) — ليست درس فهرس في كتاب arb4.pdf؛ موسومة كذلك نهائيًا ولا تُحسب هيكل كتاب.')
for p in ['pe-1', 'pe-2', 'pe-3', 'pe-4', 'pe-5']:
    DISPOSITIONS[p] = ('labeled-no-pupil-book',
                       'لا كتاب تلميذ للتربية البدنية في مجموعة إصدار 2021 (structures.json: no_pupil_book) — مهارات حركية عامة موسومة غير متحقق من كتاب؛ تأكيد وضع المادة في مدرسة الأخ بوابة فارس.')

GAME_FOR_SUBJECT = {
    'AR': ['letter-hunter', 'word-builder', 'memory'],
    'MA': ['number-train', 'shop'],
    'EN': ['memory'],
    'SC': ['maze', 'daily'],
    'IS': ['daily'],
    'ICT': ['daily'],
    'ART': ['daily'],
    'PE': ['daily'],
}


def load(name):
    return json.loads((C / name).read_text(encoding='utf-8'))


def main():
    matrix = load('curriculum-matrix.json')
    # recovery lessons by matrixSkillId (fall back to lesson id == matrix id)
    rec_index = load('recovery/lessons/index.json')['lessons']
    full_loop = {}
    for lid in rec_index:
        les = load(f'recovery/lessons/{lid}.json')
        mid = les.get('matrixSkillId') or lid
        full_loop.setdefault(mid, []).append(lid)
    # existing lessons without matrixSkillId: map by known correspondence
    full_loop.setdefault('ar-f01', []).append('ar-f01')
    full_loop.setdefault('ar-f02', []).append('ar-f02')
    full_loop.setdefault('is-1-h1', []).append('is-1-h1')
    full_loop.setdefault('is-2-3', []).append('is-2-3')
    # curriculum packs
    curr = {}
    ca = load('curriculum-arabic.json')
    for u in ca.get('units', []):
        for l in u.get('lessons', []):
            curr[l['id']] = 'curriculum-arabic'
    cm = load('curriculum-math.json')
    for u in cm.get('units', []):
        for l in u.get('lessons', []):
            # app id m1-1 -> matrix ma-1-1
            mid = 'ma-' + l['id'][1:]
            curr[mid] = 'curriculum-math'
    # phonics stages cover foundation skills
    phonics_cover = {'ar-f02': ['phstage-short-vowels', 'phstage-long-vowels', 'phstage-sukoon',
                                'phstage-shadda', 'phstage-tanween', 'phstage-hamza-forms', 'phstage-ta-marbuta'],
                     'ar-f03': ['phstage-syllables', 'phstage-blending', 'phstage-analysis'],
                     'ar-f05': ['phstage-sentences', 'phstage-decode-unseen'],
                     'ar-f01': ['arabic-letters (28 lessons)']}
    entries = []
    counts = {'full-loop': 0, 'curriculum-built': 0, 'practice-only': 0, 'gap': 0}
    evidence_counts = {}
    for subj in matrix['subjects']:
        if subj['id'] == 'HI':
            continue  # archived by Fariss's decision, outside build scope
        for sk in subj['skills']:
            sid = sk['id']
            evidence, note = DISPOSITIONS.get(sid, (sk.get('evidence', ''), sk.get('evidenceNote', '')))
            evidence_counts[evidence] = evidence_counts.get(evidence, 0) + 1
            lessons = sorted(set(full_loop.get(sid, [])))
            status, gap_reason = None, ''
            if lessons:
                status = 'full-loop'
            elif sid in curr:
                status = 'curriculum-built'
                lessons = [sid]
            elif sid in phonics_cover:
                status = 'practice-only'
                lessons = phonics_cover[sid]
            elif subj['id'] == 'EN':
                status = 'practice-only'
                lessons = ['english packs (letters/phonics/reading/topics)']
                gap_reason = 'حزم إنجليزية عامة موجودة؛ درس حلقة كاملة لكل درس SMILE لم يُبنَ بعد.'
            elif subj['id'] == 'AR' and sid.startswith('ar-gr-'):
                status = 'practice-only'
                lessons = ['curriculum-arabic grammar sections']
                gap_reason = 'قواعد الكتاب موجودة في دروس المنهج؛ درس حلقة كاملة لكل قاعدة لم يُبنَ بعد.'
            else:
                status = 'gap'
                gap_reason = 'لا درس مبني بعد — مهارة موثقة الهيكل بانتظار البناء في جولات قادمة.'
            counts[status] += 1
            entries.append({
                'skillId': sid, 'subjectId': subj['id'], 'subjectAr': subj['titleAr'],
                'titleAr': sk['titleAr'], 'unitAr': sk.get('unit', ''),
                'evidence': evidence, 'evidenceNoteAr': note,
                'status': status, 'lessonIds': lessons,
                'gameIds': GAME_FOR_SUBJECT.get(subj['id'], ['daily']),
                'gapReasonAr': gap_reason,
            })
    total = len(entries)
    assert total == 286, f'registry total {total} != 286'
    registry = {
        'title': 'سجل ربط المهارة بالدرس — أكاديمية الأبطال (جولة 7)',
        'date': '2026-12-21',
        'totalSkills': total,
        'mapped': total,
        'counts': counts,
        'evidenceCounts': evidence_counts,
        'fullLoopPct': round(100 * counts['full-loop'] / total, 1),
        'builtPct': round(100 * (counts['full-loop'] + counts['curriculum-built']) / total, 1),
        'entries': entries,
    }
    (C / 'skill-registry.json').write_text(json.dumps(registry, ensure_ascii=False, indent=1), encoding='utf-8')
    print(json.dumps({k: registry[k] for k in ('totalSkills', 'counts', 'evidenceCounts', 'fullLoopPct', 'builtPct')}, ensure_ascii=False, indent=1))


if __name__ == '__main__':
    main()
