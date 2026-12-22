# -*- coding: utf-8 -*-
"""فحص صحة المحتوى: python3 scripts/validate-content.py — يفشل بصوت عالٍ عند أي خطأ."""
import json, pathlib, sys
C=pathlib.Path('src/content'); errors=[]
def load(n):
    try: return json.loads((C/n).read_text(encoding='utf-8'))
    except Exception as e: errors.append(f'{n}: {e}'); return []
def chk(cond,msg):
    if not cond: errors.append(msg)
def ans_in_opts(obj,label):
    if 'options' in obj and 'answer' in obj:
        chk(obj['answer'] in obj['options'], f"{label}: answer not in options")
        chk(len(set(obj['options']))==len(obj['options']), f"{label}: duplicate options")

letters=load('arabic-letters.json')
chk(len(letters)==28, f'letters count {len(letters)} != 28')
for L in letters:
    for k in ['letter','name','word','emoji','sound','audioKey','forms','harakat','examples','exercises','dots','similarShape','similarSound','soundExample','audioKeySound']:
        chk(k in L, f"{L.get('id')} missing {k}")
    chk(len(L.get('exercises',[]))>=3, f"{L.get('id')} exercises <3")
harakat=load('harakat.json'); chk(len(harakat)==9,'harakat != 9')
words=load('arabic-words.json')
chk(len(words)==100, f'words {len(words)} != 100')
chk(len({w["word"] for w in words})==100,'duplicate words')
for w in words:
    for k in ['phoneticLevel','meaningAr','exampleAr','sudanese','syllables','letters','exercises']:
        chk(k in w, f"{w.get('id')} missing {k}")
    chk(w.get('phoneticLevel') in (1,2,3), f"{w.get('id')} bad phoneticLevel")
    chk(len(w.get('syllables',[]))>=1, f"{w.get('id')} no syllables")
sud=sum(1 for w in words if w.get('sudanese')); chk(sud>=25, f'sudanese words {sud} < 25')
stories=load('stories.json')
chk(len(stories)==30, f'stories {len(stories)} != 30')
for s in stories:
    ans_in_opts(s, s.get('id'))
    chk(len(s['sentences'])>=3, f"{s['id']} sentences <3")
    chk(s.get('level') in (1,2,3), f"{s['id']} bad level")
    chk(len(s.get('sentencesDiacritized',[]))==len(s['sentences']), f"{s['id']} diacritized count mismatch")
    qs=s.get('questions',[])
    chk(len(qs)>=3, f"{s['id']} questions <3")
    types={q['type'] for q in qs}
    chk('direct' in types, f"{s['id']} no direct question")
    chk(bool(types & {'inference','order'}), f"{s['id']} no inference/order question")
    chk(bool(types & {'character','place'}), f"{s['id']} no character/place question")
    for q in qs: ans_in_opts(q, q.get('id'))
    chk(len(s.get('characters',[]))>=1, f"{s['id']} no characters")
    chk(bool(s.get('place')), f"{s['id']} no place")
for lvl in (1,2,3):
    chk(sum(1 for s in stories if s.get('level')==lvl)==10, f'story level {lvl} != 10')
math=load('math-exercises.json')
chk(len(math)>=100, f'math {len(math)} < 100')
for m in math: ans_in_opts(m, m.get('id'))
mskills={m['skill'] for m in math}
for need in ['numbers-0-20','addition','subtraction','multiplication','division','fractions','place-value']:
    chk(need in mskills, f'math skill missing {need}')
en=load('english-letters.json'); chk(len(en)==26,'english != 26')
for L in en:
    for k in ['upper','lower','word','emoji','phonics','sentence','exercises']:
        chk(k in L, f"{L.get('id')} missing {k}")
topics=load('english-topics.json')
chk(len(topics)==12, f'topics {len(topics)} != 12')
for t in topics:
    chk(len(t['items'])>=8, f"{t['id']} items <8")
    for it in t['items']:
        for k in ['word','arabic','emoji','audioKey','example']:
            chk(k in it, f"{t['id']}/{it.get('word')} missing {k}")

# ---- Round 1 files ----
skills=load('skills.json')
skill_ids={s['id'] for s in skills}
for dom,need in [('arabic',26),('math',25),('english',13),('science',6),('islamic',2),('ict',2)]:  # 74 مهارة بعد دروس recovery (اجتماع 004: المُتحقق من skills.json فعليًا)
    chk(sum(1 for s in skills if s['domain']==dom)==need, f'skills {dom} != {need}')
for s in skills:
    for p in s['prerequisites']:
        chk(p in skill_ids, f"{s['id']} prerequisite {p} not a skill")
    for k in ['titleAr','order','route','descriptionAr']:
        chk(k in s, f"{s['id']} missing {k}")
legacy={lg for s in skills for lg in s.get('legacyIds',[])}
for ms in mskills:
    chk(ms in legacy, f'math legacy skill {ms} not mapped in skills.json')

phon=load('arabic-phonics.json'); stages=phon.get('stages',[])
chk(len(stages)>=11, f'arabic phonics stages {len(stages)} < 11')
phon_drills=0
for st in stages:
    chk(st['skillId'] in skill_ids, f"{st['id']} bad skillId")
    chk(len(st['drills'])>=6, f"{st['id']} drills <6")
    for d in st['drills']:
        phon_drills+=1; ans_in_opts(d, d.get('id'))
        chk(d['type'] in ('sound-awareness','discrimination','analysis','blend','decode','hamza-forms','ta-marbuta'), f"{d['id']} bad type")  # hamza/ta stages added Round 7
word_set={w['word'] for w in words}
for st in stages:
    if st['id']=='phstage-decode-unseen':
        for d in st['drills']:
            chk(d['answer'] not in word_set, f"{d['id']} decode word already in arabic-words")

sim=load('similar-letters.json')
sim_drills=0
for kind in ('shapeGroups','soundGroups'):
    for g in sim.get(kind,[]):
        chk(len(g['drills'])>=3, f"{g['id']} drills <3")
        for d in g['drills']: sim_drills+=1; ans_in_opts(d, d.get('id'))
chk(len(sim.get('shapeGroups',[]))==9,'shapeGroups != 9')
chk(len(sim.get('soundGroups',[]))==8,'soundGroups != 8')

dic=load('dictation.json'); dic_items=0
chk(len(dic.get('levels',[]))==3,'dictation levels != 3')
for lv in dic.get('levels',[]):
    chk(len(lv['items'])>=15, f"dictation level {lv['level']} items <15")
    for it in lv['items']:
        dic_items+=1
        chk(it['audioText']==it['word'], f"{it['id']} audioText != word")
        w=next((x for x in words if x['word']==it['word']),None)
        chk(w is not None and w['phoneticLevel']==lv['level'], f"{it['id']} word phoneticLevel mismatch")

wps=load('word-problems.json')
chk(len(wps)>=24, f'word problems {len(wps)} < 24')
for p in wps:
    a,b,op=p['a'],p['b'],p['op']
    exp={'+':a+b,'-':a-b,'*':a*b,'/':a//b if b else None}[op]
    chk(p['answer']==exp, f"{p['id']} answer {p['answer']} != {exp}")
    chk(op!='/' or a%b==0, f"{p['id']} division not exact")
    chk(len(p['stepsAr'])==4, f"{p['id']} steps != 4")
    chk(len(p['distractors'])==3 and p['answer'] not in p['distractors'], f"{p['id']} bad distractors")
    chk(p['skillId']=='math-word-problems', f"{p['id']} bad skillId")

eph=load('english-phonics.json'); eph_drills=0
chk(len(eph.get('stages',[]))>=8,'english phonics stages < 8')
for st in eph.get('stages',[]):
    chk(st['skillId'] in skill_ids, f"{st['id']} bad skillId")
    chk(len(st['drills'])>=6, f"{st['id']} drills <6")
    for d in st['drills']: eph_drills+=1; ans_in_opts(d, d.get('id'))
chk(len(eph.get('sightWords',[]))>=30,'sightWords < 30')
for sw in eph.get('sightWords',[]):
    chk(bool(sw.get('sentence')), f"sight word {sw.get('word')} no sentence")

eread=load('english-reading.json'); eread_texts=0
for lv in eread.get('levels',[]):
    chk(len(lv['texts'])>=4, f"reading level {lv['level']} texts <4")
    for t in lv['texts']:
        eread_texts+=1
        chk(len(t['questions'])>=3, f"{t['id']} questions <3")
        for q in t['questions']: ans_in_opts(q, q.get('id'))

ewrite=load('english-writing.json'); exs=ewrite.get('exercises',[])
chk(len(exs)>=40, f'english writing {len(exs)} < 40')
wtypes={e['type'] for e in exs}
for need in ['copy-letter','copy-word','build-sentence','pronoun','verb-be','singular-plural','question-word']:
    chk(need in wtypes, f'english writing type missing {need}')
for e in exs:
    if 'options' in e and e['type']!='build-sentence': ans_in_opts(e, e.get('id'))
    if e['type']=='build-sentence' and 'options' in e and len(e['options'])>=2 and ' ' in e['options'][0]:
        ans_in_opts(e, e.get('id'))

# ---- Round 2: fluency, deep-English completion ----
import re as _re2
_DIAC2=_re2.compile(r'[\u064b-\u0652\u0670]')
def _fully_diac(sentences):
    return all(_DIAC2.search(w) for s in sentences for w in s.split())
def _strip_diac(t): return _re2.sub(r'[\u064b-\u0652\u0670\u0640]','',t)
# every level-1 (and level-2 beginner) story fully diacritized
for s in stories:
    if s.get('level') in (1,2):
        chk(_fully_diac(s.get('sentencesDiacritized',[])), f"{s['id']} beginner story not fully diacritized")
        chk(s.get('fullyDiacritized') is True, f"{s['id']} fullyDiacritized flag missing")
aflu=load('arabic-fluency.json'); aflu_texts=0
chk(len(aflu.get('levels',[]))==3,'arabic fluency levels != 3')
for lv in aflu.get('levels',[]):
    chk(len(lv['texts'])==6, f"arabic fluency level {lv['level']} texts != 6")
    for t in lv['texts']:
        aflu_texts+=1
        chk(t.get('unseen') is True, f"{t['id']} unseen flag missing")
        chk(len(t.get('sentencesDiacritized',[]))==len(t.get('sentencesPlain',[])) and len(t['sentencesDiacritized'])>=3, f"{t['id']} fluency versions mismatch")
        chk([_strip_diac(s) for s in t['sentencesDiacritized']]==t['sentencesPlain'], f"{t['id']} plain version != stripped diacritized")
        wc=sum(len(_strip_diac(s).split()) for s in t['sentencesDiacritized'])
        chk(t.get('wordCount')==wc, f"{t['id']} wordCount {t.get('wordCount')} != {wc}")
        if lv['level'] in (1,2):
            chk(_fully_diac(t['sentencesDiacritized']), f"{t['id']} fluency text not fully diacritized")
        chk(len(t.get('targetSounds',[]))>=1, f"{t['id']} no targetSounds")
        chk(len(t.get('questions',[]))==3, f"{t['id']} fluency questions != 3")
        for q in t['questions']:
            ans_in_opts(q, q.get('id'))
            chk(q.get('type') in ('direct','inference','vocab','sequence'), f"{q['id']} bad fluency question type")
        plain=' '.join(t['sentencesPlain'])
        chk(len(t.get('newWords',[]))>=1, f"{t['id']} no newWords")
        for nw in t.get('newWords',[]):
            chk(nw not in word_set, f"{t['id']} newWord {nw} already in arabic-words")
            chk(nw in plain, f"{t['id']} newWord {nw} not in text")
# English reading expanded to 36 with varied comprehension
eread2=load('english-reading.json'); eread2_texts=0; eread_qtypes=set()
for lv in eread2.get('levels',[]):
    chk(len(lv['texts'])==12, f"english reading level {lv['level']} texts != 12")
    for t in lv['texts']:
        eread2_texts+=1
        chk(t.get('wordCount')==sum(len(s.split()) for s in t['sentences']), f"{t['id']} wordCount mismatch")
        chk(bool(t.get('targetPhonics')), f"{t['id']} no targetPhonics")
        for q in t['questions']:
            eread_qtypes.add(q.get('type'))
            chk(q.get('type') in ('literal','inference','vocab','sequence'), f"{q['id']} bad reading question type")
chk(eread_qtypes=={'literal','inference','vocab','sequence'}, f'english reading question types incomplete: {eread_qtypes}')
edial=load('english-dialogues.json')
chk(len(edial.get('listening',[]))>=18, 'english listening items < 18')
for it in edial.get('listening',[]):
    ans_in_opts(it, it.get('id')); chk(bool(it.get('audioText')), f"{it['id']} no audioText")
    chk(it.get('kind') in ('instruction','sentence'), f"{it['id']} bad listening kind")
chk(len(edial.get('dialogues',[]))==18, 'english dialogues != 18')
for d in edial.get('dialogues',[]):
    ans_in_opts(d, d.get('id'))
    chk(len(d.get('turns',[]))>=2 and d['turns'][-1]['text']=='___', f"{d['id']} dialogue must end with reply blank")
eprod=load('english-production.json')
chk(len(eprod.get('sentenceBuilding',[]))==18,'sentence building != 18')
for b in eprod.get('sentenceBuilding',[]):
    chk(sorted(b['scrambled'])==sorted(b['words']), f"{b['id']} scrambled is not a permutation of words")
    chk(' '.join(b['words'])+'.'==b['target'] or ' '.join(b['words'])==b['target'].rstrip('.'), f"{b['id']} words do not form target")
    chk(b['scrambled']!=b['words'], f"{b['id']} scrambled equals solution order")
chk(len(eprod.get('writingPrompts',[]))==12,'writing prompts != 12')
for wp in eprod.get('writingPrompts',[]):
    chk(len(wp.get('wordBank',[]))>=5, f"{wp['id']} wordBank < 5")
    chk(wp.get('minWords',0)>=3, f"{wp['id']} minWords < 3")
    ex_words={w.strip('.,!?').lower() for w in wp['example'].split()}
    bank={w.lower() for w in wp['wordBank']}
    sight={w['word'].lower() for w in eph.get('sightWords',[])}
    chk(len(ex_words)>=wp['minWords'], f"{wp['id']} example shorter than minWords")
chk(len(eprod.get('decodingSets',[]))>=4,'decoding sets < 4')
for ds in eprod.get('decodingSets',[]):
    chk(ds['skillId'] in skill_ids, f"{ds['id']} bad skillId")
    taught=set(ds['taughtGraphemes'])
    chk(len(ds['words'])>=6, f"{ds['id']} decoding words < 6")
    for w in ds['words']:
        chk(w.get('isSightWord') is False, f"{ds['id']}/{w['word']} decodable word flagged as sight word")
        chk(set(w['graphemes'])<=taught, f"{ds['id']}/{w['word']} uses untaught graphemes {set(w['graphemes'])-taught}")
for sw in eprod.get('sightWords',[]):
    chk(sw.get('isSightWord') is True, f"sight word {sw.get('word')} not flagged separate")
chk(len(eprod.get('reviewSets',[]))>=3,'review sets < 3')
dec_ids={ds['id'] for ds in eprod.get('decodingSets',[])}
for rs in eprod.get('reviewSets',[]):
    chk(set(rs['coversStages'])<=dec_ids, f"{rs['id']} covers unknown decoding stage")
    chk(len(rs['words'])>=4 and len(rs['sentences'])>=2, f"{rs['id']} review set too small")

# ---- Curriculum (Sudanese grade 4) ----
curr_ar = load('curriculum-arabic.json')
curr_ma = load('curriculum-math.json')
curr_path = load('curriculum.json')
chk(len(curr_ar.get('units', [])) == 5, 'curriculum arabic units != 5')
ar_lessons = 0; poem_count = 0
for u in curr_ar.get('units', []):
    chk(len(u['lessons']) == 5, f"{u['id']} lessons != 5")
    for l in u['lessons']:
        ar_lessons += 1
        chk(len(l['sentencesDiacritized']) == len(l['sentencesPlain']) >= 4, f"{l['id']} sentences mismatch")
        chk(len(l['vocab']) >= 5, f"{l['id']} vocab < 5")
        chk(2 <= len(l.get('objectivesAr', [])) <= 4, f"{l['id']} objectives not 2-4")
        chk(len(l.get('practiceSets', [])) == 4 and all(len(s['questions']) == 4 for s in l['practiceSets']), f"{l['id']} practiceSets != 4x4")
        chk(len(l.get('masteryTest', {}).get('questions', [])) == 10, f"{l['id']} masteryTest != 10")
        pids = {q['id'] for s in l['practiceSets'] for q in s['questions']}
        mids = {q['id'] for q in l['masteryTest']['questions']}
        chk(not (pids & mids), f"{l['id']} practice/mastery overlap")
        for s in l['practiceSets']:
            for q in s['questions']: ans_in_opts(q, q.get('id'))
        for q in l['masteryTest']['questions']: ans_in_opts(q, q.get('id'))
        chk(len(l['questions']) == 4, f"{l['id']} questions != 4")
        for q in l['questions']: ans_in_opts(q, q.get('id'))
        chk(bool(l['dictation']['sentence']), f"{l['id']} no dictation")
        chk(bool(l['expressionAr']), f"{l['id']} no expression prompt")
        if l['kind'] == 'poem':
            poem_count += 1
            chk(len(l.get('verses', [])) >= 4, f"{l['id']} verses < 4")
chk(poem_count == 7, f'poems {poem_count} != 7')
chk(len(curr_ar.get('grammar', [])) == 9, 'grammar topics != 9')
for g in curr_ar.get('grammar', []):
    chk(len(g['drills']) == 8, f"{g['id']} drills != 8")
    chk(bool(g['explanationAr']), f"{g['id']} no explanation")
    for d in g['drills']: ans_in_opts(d, d.get('id'))
chk(len(curr_ma.get('units', [])) == 6, 'curriculum math units != 6')
ma_lessons = 0; ma_ex = 0
for u in curr_ma.get('units', []):
    for l in u['lessons']:
        ma_lessons += 1
        chk(l['skillId'] in skill_ids, f"{l['id']} bad skillId {l['skillId']}")
        items = [e for s in l.get('practiceSets', []) for e in s['exercises']] + l.get('masteryTest', {}).get('exercises', [])
        chk(len(l.get('practiceSets', [])) == 4 and all(len(s['exercises']) == 4 for s in l['practiceSets']), f"{l['id']} practiceSets != 4x4")
        chk(len(l.get('masteryTest', {}).get('exercises', [])) >= 10, f"{l['id']} masteryTest < 10")
        chk(len({e['prompt'] for e in items}) >= 26, f"{l['id']} unique prompts < 26")
        chk(bool(l.get('methodAr')) and bool(l.get('visualAr')) and bool(l.get('workedExample')), f"{l['id']} missing method/visual/workedExample")
        for e in items:
            ma_ex += 1; ans_in_opts(e, e.get('id'))
chk(ma_lessons == 40, f'curriculum math lessons {ma_lessons} != 40')
chk(len(curr_ma.get('wordProblems', [])) == 12, 'curriculum word problems != 12')
for w in curr_ma.get('wordProblems', []):
    ans_in_opts(w, w.get('id'))
    chk(w['skillId'] in skill_ids, f"{w['id']} bad skillId")
chk([u['unitId'] for u in curr_path.get('arabicUnits', [])] == [u['id'] for u in curr_ar.get('units', [])], 'curriculum path arabic order mismatch')
chk([u['unitId'] for u in curr_path.get('mathUnits', [])] == [u['id'] for u in curr_ma.get('units', [])], 'curriculum path math order mismatch')
for pu in curr_path.get('arabicUnits', []):
    src = next(u for u in curr_ar['units'] if u['id'] == pu['unitId'])
    chk(pu['lessonIds'] == [l['id'] for l in src['lessons']], f"{pu['id']} path lessons mismatch")
for pu in curr_path.get('mathUnits', []):
    src = next(u for u in curr_ma['units'] if u['id'] == pu['unitId'])
    chk(pu['lessonIds'] == [l['id'] for l in src['lessons']], f"{pu['id']} path lessons mismatch")

# unique ids across ALL json (recursive)
ids=[]
def collect(x):
    if isinstance(x,dict):
        if 'id' in x: ids.append(x['id'])
        for v in x.values(): collect(v)
    elif isinstance(x,list):
        for v in x: collect(v)
# Duplicate check is per-file: cross-file ids are references by design
# (curriculum-matrix/skill-registry/book subjects point at lesson ids).
for f in C.glob('*.json'):
    ids=[]
    collect(json.loads(f.read_text(encoding='utf-8')))
    fdups=sorted({i for i in ids if ids.count(i)>1})
    chk(not fdups, f'duplicate ids in {f.name}: {fdups[:8]}')
dups=[]
chk(not dups, f'duplicate ids: {dups[:8]}')

if errors:
    print('CONTENT INVALID:'); [print(' -',e) for e in errors]; sys.exit(1)
topic_items=sum(len(t['items']) for t in topics)
story_qs=sum(len(s['questions']) for s in stories)
print(f"CONTENT OK: letters={len(letters)} harakat={len(harakat)} words={len(words)}(sudanese={sud}) stories={len(stories)}(questions={story_qs}) math={len(math)} english={len(en)} topics={len(topics)}(items={topic_items}) skills={len(skills)} arabicPhonicsStages={len(stages)}(drills={phon_drills}) similarDrills={sim_drills} dictation={dic_items} wordProblems={len(wps)} englishPhonicsDrills={eph_drills} sightWords={len(eph.get('sightWords',[]))} readingTexts={eread_texts} writingExercises={len(exs)} arabicFluencyTexts={aflu_texts} englishReadingTexts={eread2_texts} englishListening={len(edial.get('listening',[]))} englishDialogues={len(edial.get('dialogues',[]))} sentenceBuilding={len(eprod.get('sentenceBuilding',[]))} writingPrompts={len(eprod.get('writingPrompts',[]))} decodingSets={len(eprod.get('decodingSets',[]))} curriculumArabicLessons={ar_lessons} poems={poem_count} grammarTopics={len(curr_ar.get('grammar',[]))} curriculumMathLessons={ma_lessons} curriculumMathExercises={ma_ex}")
