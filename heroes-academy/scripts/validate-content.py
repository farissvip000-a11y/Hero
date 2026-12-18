# -*- coding: utf-8 -*-
"""فحص صحة المحتوى: python3 scripts/validate-content.py — يفشل بصوت عالٍ عند أي خطأ."""
import json, pathlib, sys
C=pathlib.Path('src/content'); errors=[]
def load(n):
    try: return json.loads((C/n).read_text(encoding='utf-8'))
    except Exception as e: errors.append(f'{n}: {e}'); return []
letters=load('arabic-letters.json')
if len(letters)!=28: errors.append(f'letters count {len(letters)} != 28')
for L in letters:
    for k in ['letter','name','word','emoji','sound','audioKey','forms','harakat','examples','exercises']:
        if k not in L: errors.append(f"{L.get('id')} missing {k}")
    if len(L.get('exercises',[]))<3: errors.append(f"{L.get('id')} exercises <3")
harakat=load('harakat.json')
if len(harakat)!=9: errors.append('harakat != 9')
words=load('arabic-words.json')
if len(words)!=100: errors.append(f'words {len(words)} != 100')
if len({w["word"] for w in words})!=100: errors.append('duplicate words')
stories=load('stories.json')
if len(stories)!=30: errors.append(f'stories {len(stories)} != 30')
for s in stories:
    if s['answer'] not in s['options']: errors.append(f"{s['id']} answer not in options")
    if len(s['sentences'])<3: errors.append(f"{s['id']} sentences <3")
math=load('math-exercises.json')
if len(math)<100: errors.append(f'math {len(math)} < 100')
for m in math:
    if m['answer'] not in m['options']: errors.append(f"{m['id']} answer not in options")
    if len(set(m['options']))!=len(m['options']): errors.append(f"{m['id']} duplicate options")
skills={m['skill'] for m in math}
for need in ['numbers-0-20','addition','subtraction','multiplication','division','fractions','place-value']:
    if need not in skills: errors.append(f'math skill missing {need}')
en=load('english-letters.json')
if len(en)!=26: errors.append('english != 26')
for L in en:
    for k in ['upper','lower','word','emoji','phonics','sentence','exercises']:
        if k not in L: errors.append(f"{L.get('id')} missing {k}")
topics=load('english-topics.json')
if len(topics)<8: errors.append('topics < 8')
ids=[]
for f in C.glob('*.json'):
    d=json.loads(f.read_text(encoding='utf-8'))
    if isinstance(d,list): ids += [x.get('id') for x in d if isinstance(x,dict)]
dups=[i for i in set(ids) if ids.count(i)>1]
if dups: errors.append(f'duplicate ids: {dups[:5]}')
if errors:
    print('CONTENT INVALID:'); [print(' -',e) for e in errors]; sys.exit(1)
print(f'CONTENT OK: letters={len(letters)} harakat={len(harakat)} words={len(words)} stories={len(stories)} math={len(math)} english={len(en)} topics={len(topics)}')
