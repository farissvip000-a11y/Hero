import { useEffect, useMemo, useState } from 'react';
import { View, Text, Pressable, ScrollView, StyleSheet, TextInput } from 'react-native';
import { useLocalSearchParams, router } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { content } from '../../src/content';
import { useCurriculum } from '../../src/components/useCurriculum';
import { colors, radii, spacing, MIN_TOUCH, WORLD_THEMES } from '../../src/theme/colors';
import { ScreenHeader, ChoiceButton, PrimaryButton, Card } from '../../src/components/ui';
import { useTextScale, useSpeak } from '../../src/components/hooks';
import { recordAttempt, computeReward, grantReward, getAllMastery, getMasteryState, type MasteryStateName } from '../../src/components/engineAdapter';
import SyncReader, { type SyncLine } from '../../src/components/SyncReader';
import { AUDIO_PENDING_NOTICE_AR, isBlockedClip } from '../../src/audio/approval';
import { lessonGate } from '../../src/engine/mathLadder';
import { markLessonDone } from './index';
import Celebration from '../../src/components/Celebration';
import BookImages, { FarissVoiceBadge } from '../../src/components/BookImages';
import { Breadcrumb, LessonEnd } from '../../src/components/Chrome';
import bookLookupDoc from '../../src/content/book/book-lookup.json';
const bookLookup = (id: string) => { const d = bookLookupDoc as { e: { c: string; n: string; l: boolean }[]; k: Record<string, number> }; const i = d.k[id]; return i === undefined ? undefined : d.e[i]; };

function findArabicLesson(ar: any, id: string) {
  for (const u of ar?.units ?? []) { const l = u.lessons.find((x: any) => x.id === id); if (l) return { unit: u, lesson: l }; }
  return null;
}
function findMathLesson(ma: any, id: string) {
  for (const u of ma?.units ?? []) { const l = u.lessons.find((x: any) => x.id === id); if (l) return { unit: u, lesson: l }; }
  return null;
}

export default function CurriculumLesson() {
  const curriculumContent = useCurriculum();
  const ar = curriculumContent?.curriculumArabic as any;
  const ma = curriculumContent?.curriculumMath as any;
  const { id } = useLocalSearchParams<{ id: string }>();
  const scale = useTextScale();
  const speak = useSpeak();
  const [celebrate, setCelebrate] = useState(false);
  const [finished, setFinished] = useState(false);

  const arFound = useMemo(() => (id ? findArabicLesson(ar, id) : null), [id, ar]);
  const maFound = useMemo(() => (id ? findMathLesson(ma, id) : null), [id, ma]);
  const grammar = useMemo(() => ar?.grammar?.find((g: any) => g.id === id), [id, ar]);

  async function complete(lessonId: string, skillId: string, okRatio: number) {
    await markLessonDone(lessonId);
    await recordAttempt(skillId, okRatio >= 0.8, { independent: true, hintLevel: 0 });
    const r = computeReward({ base: 15, independent: true, hintLevel: 0 });
    await grantReward(r);
    setFinished(true); setCelebrate(true);
  }

  if (!curriculumContent) return (<View style={s.wrap}><ScreenHeader title="الدرس" instructionAr="جاري التحميل…" /></View>);
  const book = id ? bookLookup(id) : undefined;
  const crumb = book?.c
    ?? (grammar ? `اللغة العربية ← قواعد: ${grammar.title}` : 'الرياضيات ← مسائل لفظية');
  const next = book?.l ? book : null;
  const nextRoute = book?.n ?? '/subject/math';
  const wrapLesson = (node: React.ReactNode) => (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Breadcrumb text={crumb} />
      <View style={{ flex: 1 }}>{node}</View>
      {finished ? (
        <View style={{ padding: spacing.md }}>
          <LessonEnd nextRoute={nextRoute} nextLabel={next ? 'الدرس التالي ▶️' : 'خريطة المادة 🗺️'} />
        </View>
      ) : null}
    </View>
  );
  if (id === 'word-problems') return wrapLesson(<WordProblems scale={scale} speak={speak} onDone={() => { setCelebrate(true); setFinished(true); }} celebrate={celebrate} />);
  if (grammar) return wrapLesson(<GrammarLesson g={grammar} scale={scale} speak={speak} finished={finished} celebrate={celebrate} onDone={(ratio: number) => complete(grammar.id, 'ar-grammar', ratio)} />);
  if (maFound) return wrapLesson(<MathLesson unit={maFound.unit} lesson={maFound.lesson} scale={scale} speak={speak} finished={finished} celebrate={celebrate} onDone={(ratio: number) => complete(maFound.lesson.id, maFound.lesson.skillId, ratio)} />);
  if (arFound) return wrapLesson(<ArabicLesson unit={arFound.unit} lesson={arFound.lesson} scale={scale} speak={speak} finished={finished} celebrate={celebrate} onDone={(ratio: number) => complete(arFound.lesson.id, 'ar-curriculum-reading', ratio)} />);
  return (
    <View style={s.wrap}><ScreenHeader title="الدرس" theme={WORLD_THEMES.curriculum} />
      <Text style={{ fontSize: 16 * scale, color: colors.text }}>لم نجد هذا الدرس.</Text></View>
  );
}

/**
 * Lesson sound button (meeting 005): speaks the exact lesson text
 * through its recorded/generated clip (text→key map; Team 2 generates
 * missing clips as gen_ar_* keyed by the same texts). Trial gate +
 * honest label; when no clip exists yet it renders the honest
 * «قيد التسجيل» state — never an enabled-but-silent button, never
 * device TTS.
 */
function LessonSoundButton({ text, label, scale, speak }: any) {
  const [hasClip, setHasClip] = useState<boolean | null>(null);
  const [missing, setMissing] = useState(false);
  useEffect(() => {
    let live = true;
    setHasClip(null);
    setMissing(false);
    void import('../../src/audio/speak')
      .then(async (sp) => { const ok = await sp.hasInstructionClip(text, 'ar'); if (live) setHasClip(ok); })
      .catch(() => { if (live) setHasClip(false); });
    return () => { live = false; };
  }, [text]);
  if (hasClip === false || missing) {
    return (
      <Text accessibilityRole="text" accessibilityLabel="الصوت قيد التسجيل"
        style={{ fontSize: 13 * scale, fontWeight: '700', color: colors.muted }}>
        🔇 الصوت قيد التسجيل
      </Text>
    );
  }
  return (
    <Pressable
      focusable
      accessibilityRole="button"
      accessibilityLabel={`${label} (مولّد — اعتماد فارس النهائي لاحقًا)`}
      style={s.soundBtn}
      onPress={() => {
        void speak.speakInstruction(text, 'ar').then((r: string) => {
          if (r === 'no-clip' || r === 'gate-blocked') setMissing(true);
        });
      }}
    >
      <Text style={{ fontSize: 16 * scale, fontWeight: '800', color: '#fff' }}>🔊 {label}</Text>
    </Pressable>
  );
}

/** Generic question runner: practice sets or mastery test. */
function QuestionRunner({ questions, scale, skillId, onFinish, speak }: any) {
  const [idx, setIdx] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [score, setScore] = useState(0);
  const q = questions[idx];
  async function answer(opt: string) {
    if (picked) return;
    setPicked(opt);
    const ok = opt === q.answer;
    if (ok) { setScore(score + 1); speak?.successFeedback(); } else speak?.gentleFeedback();
    await recordAttempt(skillId, ok, { independent: true, hintLevel: 0, errorType: ok ? undefined : 'comprehension' });
  }
  async function next() {
    const finalScore = score + (picked === q.answer ? 0 : 0);
    setPicked(null);
    if (idx + 1 >= questions.length) onFinish(finalScore / questions.length);
    else setIdx(idx + 1);
  }
  if (!q) return null;
  return (
    <View style={{ gap: spacing.sm }}>
      <Text style={{ fontSize: 14 * scale, color: colors.muted }}>سؤال {idx + 1} من {questions.length} — نقاطك: {score}</Text>
      <Text style={{ fontSize: 17 * scale, color: colors.text, fontWeight: '700', lineHeight: 28 }}>{q.promptAr}</Text>
      {speak ? <LessonSoundButton text={q.promptAr} label="اسمع السؤال" scale={scale} speak={speak} /> : null}
      {q.options.map((o: string) => (
        <ChoiceButton key={o} label={o} state={picked === o ? (o === q.answer ? 'correct' : 'wrong') : picked && o === q.answer ? 'correct' : 'idle'} onPress={() => answer(o)} />
      ))}
      {picked && q.explanationAr ? <Text style={{ fontSize: 14 * scale, color: colors.muted }}>💡 {q.explanationAr}</Text> : null}
      {picked ? <PrimaryButton label={idx + 1 >= questions.length ? 'أنهِ ✓' : 'السؤال التالي'} onPress={next} /> : null}
    </View>
  );
}

function ArabicLesson({ unit, lesson, scale, speak, finished, celebrate, onDone }: any) {
  const [showDiacritics, setShowDiacritics] = useState(true);
  const [phase, setPhase] = useState<'read' | 'practice' | 'mastery'>('read');
  const [setIdx, setSetIdx] = useState(0);
  const [masteryMsg, setMasteryMsg] = useState<string | null>(null);
  const [dictPicked, setDictPicked] = useState<string | null>(null);
  const [dictClipMissing, setDictClipMissing] = useState(false);
  useEffect(() => { let live = true; void import('../../src/audio/speak').then(async (sp) => { const ok = await sp.hasClipForText(lesson.dictation.audioText); if (live) setDictClipMissing(!ok); }).catch(() => undefined); return () => { live = false; }; }, [lesson.dictation.audioText]);
  const [expression, setExpression] = useState('');
  const [savedExpr, setSavedExpr] = useState(false);

  const lines: SyncLine[] = lesson.kind === 'poem'
    ? lesson.verses.map((v: any, i: number) => ({ text: showDiacritics ? v.diacritized : v.plain, clipKey: `poem_${lesson.id}_v${i + 1}` }))
    : lesson.sentencesDiacritized.map((t: string, i: number) => ({ text: showDiacritics ? t : lesson.sentencesPlain[i], clipKey: `curr_${lesson.id}_s${i + 1}` }));

  const dictOptions = useMemo(() => {
    const correct = lesson.dictation.sentence;
    const others = lesson.sentencesPlain.filter((x: string) => x !== correct).slice(0, 2);
    return [correct, ...others].sort((a, b) => a.length - b.length);
  }, [lesson]);

  async function answerDict(opt: string) {
    if (dictPicked) return;
    setDictPicked(opt);
    const ok = opt === lesson.dictation.sentence;
    await recordAttempt('ar-dictation', ok, { independent: true, hintLevel: 0, errorType: ok ? undefined : 'spelling' });
    if (ok) speak.successFeedback(); else speak.gentleFeedback();
  }
  async function saveExpression() {
    await AsyncStorage.setItem(`expression-${lesson.id}`, expression);
    setSavedExpr(true);
  }
  async function masteryDone(ratio: number) {
    if (ratio >= 0.8) { setMasteryMsg(null); await onDone(ratio); }
    else if (ratio >= 0.6) setMasteryMsg('أحسنت المحاولة! تدريب إضافي قصير ثم أعد الاختبار بأسئلة جديدة.');
    else setMasteryMsg('لا بأس يا بطل! أعد قراءة النص واستمع إليه مرة أخرى، ثم جرّب الاختبار من جديد.');
    if (ratio < 0.8) setPhase('read');
  }

  return (
    <ScrollView style={s.wrap} contentContainerStyle={{ gap: spacing.md, paddingBottom: 40 }}>
      <ScreenHeader title={`${unit.emoji} ${lesson.title}`} instructionAr={lesson.kind === 'poem' ? 'استمع وتابع الكلمات وهي تُتخن' : 'اقرأ النص واستمع إليه'} theme={WORLD_THEMES.curriculum} />
      <FarissVoiceBadge lessonId={lesson.id} />
      <BookImages lessonId={lesson.id} />
      {lesson.kind === 'poem' && (lesson.poetAr || lesson.sourceAr) ? (
        <Text style={{ fontSize: 13 * scale, color: colors.muted, textAlign: 'center' }}>
          {lesson.poetAr ? `${lesson.poetAr} — ` : ''}{lesson.sourceAr ?? ''}
        </Text>
      ) : null}
      <Card>
        <Text style={[s.h, { fontSize: 18 * scale }]}>🎯 أهداف الدرس</Text>
        {lesson.objectivesAr.map((o: string, i: number) => (
          <Text key={i} style={{ fontSize: 15 * scale, color: colors.text }}>• {o}</Text>
        ))}
        <Text style={{ fontSize: 13 * scale, color: colors.muted }}>الدرس من ١٥ إلى ٢٥ دقيقة: استماع، قراءة متزامنة، مفردات، تدريب، ثم اختبار إتقان.</Text>
        {lines.some((l) => isBlockedClip(l.clipKey)) ? (
          <Text style={{ fontSize: 13 * scale, color: colors.muted, fontWeight: '700' }}>
            🔇 {AUDIO_PENDING_NOTICE_AR} — أهداف الاستماع تُستكمل عند اعتماد الصوت؛ اليوم نقرأ ونتدرب بالصور والكلمات.
          </Text>
        ) : null}
      </Card>
      {masteryMsg ? <Card><Text style={{ fontSize: 15 * scale, color: colors.text, fontWeight: '700' }}>💪 {masteryMsg}</Text></Card> : null}
      <View style={s.row}>
        <Pressable accessibilityLabel="إظهار الحركات أو إخفاؤها" accessibilityRole="button" style={s.chip} onPress={() => setShowDiacritics(!showDiacritics)}>
          <Text style={s.chipText}>{showDiacritics ? 'بالحركات ✓' : 'بدون حركات'}</Text>
        </Pressable>
      </View>
      <View style={{ minHeight: 320 }}>
        <SyncReader lines={lines} />
      </View>
      <Card>
        <Text style={[s.h, { fontSize: 18 * scale }]}>📝 مفردات الدرس</Text>
        {lesson.vocab.map((v: any) => (
          <Pressable key={v.word} accessibilityLabel={`كلمة ${v.word}`} accessibilityRole="button" style={s.vocabRow} onPress={() => speak.speakLessonArabic(v.word)}>
            <Text style={{ fontSize: 18 }}>🔊</Text>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 17 * scale, fontWeight: '800', color: colors.text }}>{v.word}: <Text style={{ fontWeight: '500' }}>{v.meaningAr}</Text></Text>
              <Text style={{ fontSize: 14 * scale, color: colors.muted }}>{v.exampleAr}</Text>
            </View>
          </Pressable>
        ))}
      </Card>

      {phase === 'read' ? (
        <PrimaryButton label="✏️ ابدأ التدريب" onPress={() => setPhase('practice')} />
      ) : null}
      {phase === 'practice' ? (
        <Card>
          <Text style={[s.h, { fontSize: 18 * scale }]}>✏️ {lesson.practiceSets[setIdx].titleAr} من ٤</Text>
          <QuestionRunner key={setIdx} questions={lesson.practiceSets[setIdx].questions} scale={scale} skillId="ar-curriculum-reading" speak={speak}
            onFinish={() => { if (setIdx + 1 < lesson.practiceSets.length) setSetIdx(setIdx + 1); else setPhase('mastery'); }} />
        </Card>
      ) : null}
      {phase === 'mastery' ? (
        <Card>
          <Text style={[s.h, { fontSize: 18 * scale }]}>🏆 اختبار الإتقان (١٠ أسئلة)</Text>
          <Text style={{ fontSize: 14 * scale, color: colors.muted }}>تحتاج إلى ٨٠٪ على الأقل لإكمال الدرس.</Text>
          <QuestionRunner key="mastery" questions={lesson.masteryTest.questions} scale={scale} skillId="ar-curriculum-reading" speak={speak} onFinish={masteryDone} />
        </Card>
      ) : null}

      <Card>
        <Text style={[s.h, { fontSize: 18 * scale }]}>✍️ إملاء الدرس</Text>
        <Text style={{ fontSize: 15 * scale, color: colors.muted }}>استمع إلى الجملة ثم اختر كتابتها الصحيحة.</Text>
        <PrimaryButton label="🔊 اسمع الجملة" onPress={() => speak.speakLessonArabic(lesson.dictation.audioText)} />
        {dictClipMissing ? <Text style={{ fontSize: 14 * scale, color: colors.muted }}>{AUDIO_PENDING_NOTICE_AR}</Text> : null}
        {dictOptions.map((o: string) => (
          <ChoiceButton key={o} label={o} state={dictPicked === o ? (o === lesson.dictation.sentence ? 'correct' : 'wrong') : dictPicked && o === lesson.dictation.sentence ? 'correct' : 'idle'} onPress={() => answerDict(o)} />
        ))}
      </Card>
      <Card>
        <Text style={[s.h, { fontSize: 18 * scale }]}>🗣️ تعبير</Text>
        <Text style={{ fontSize: 15 * scale, color: colors.text }}>{lesson.expressionAr}</Text>
        <TextInput value={expression} onChangeText={setExpression} multiline accessibilityLabel="اكتب تعبيرك"
          placeholder="اكتب هنا..." style={s.input} />
        <PrimaryButton label={savedExpr ? 'حُفظ تعبيرك ✓' : 'احفظ التعبير'} onPress={saveExpression} />
      </Card>
      {finished ? <Text style={[s.done, { fontSize: 17 * scale }]}>🎉 أتقنت الدرس يا بطل!</Text> : null}
      <Celebration show={celebrate} />
    </ScrollView>
  );
}

function GrammarLesson({ g, scale, speak, finished, celebrate, onDone }: any) {
  const [idx, setIdx] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [score, setScore] = useState(0);
  const d = g.drills[idx];
  async function answer(o: string) {
    if (picked) return;
    setPicked(o);
    const ok = o === d.answer;
    if (ok) setScore(score + 1);
    await recordAttempt('ar-grammar', ok, { independent: true, hintLevel: 0, errorType: ok ? undefined : 'grammar' });
  }
  async function next() {
    setPicked(null);
    if (idx + 1 >= g.drills.length) await onDone(score / g.drills.length);
    else setIdx(idx + 1);
  }
  return (
    <ScrollView style={s.wrap} contentContainerStyle={{ gap: spacing.md, paddingBottom: 40 }}>
      <ScreenHeader title={`✏️ ${g.title}`} instructionAr="اقرأ القاعدة ثم حل التدريبات" theme={WORLD_THEMES.curriculum} />
      <Card>
        <Text style={{ fontSize: 16 * scale, color: colors.text, lineHeight: 28 }}>{g.explanationAr}</Text>
        <LessonSoundButton text={g.explanationAr} label="اسمع الشرح" scale={scale} speak={speak} />
      </Card>
      <Card>
        <Text style={[s.h, { fontSize: 18 * scale }]}>تدريب {Math.min(idx + 1, g.drills.length)}/{g.drills.length}</Text>
        {idx < g.drills.length ? (
          <>
            <Text style={{ fontSize: 17 * scale, fontWeight: '700', color: colors.text }}>{d.promptAr}</Text>
            <LessonSoundButton text={d.promptAr} label="اسمع السؤال" scale={scale} speak={speak} />
            {d.options.map((o: string) => (
              <ChoiceButton key={o} label={o} state={picked === o ? (o === d.answer ? 'correct' : 'wrong') : picked && o === d.answer ? 'correct' : 'idle'} onPress={() => answer(o)} />
            ))}
            {picked ? <PrimaryButton label={idx + 1 >= g.drills.length ? 'أنهِ الدرس 🏆' : 'التالي'} onPress={next} /> : null}
          </>
        ) : <Text style={{ fontSize: 16 * scale, color: colors.text }}>نتيجتك: {score}/{g.drills.length}</Text>}
      </Card>
      {finished ? <Text style={[s.done, { fontSize: 17 * scale }]}>🎉 أكملت درس القواعد!</Text> : null}
      <Celebration show={celebrate} />
    </ScrollView>
  );
}

function MathLesson({ unit, lesson, scale, speak, finished, celebrate, onDone }: any) {
  const [gate, setGate] = useState<any>(null);
  const [phase, setPhase] = useState<'learn' | 'practice' | 'mastery'>('learn');
  const [setIdx, setSetIdx] = useState(0);
  const [masteryMsg, setMasteryMsg] = useState<string | null>(null);
  useEffect(() => {
    (async () => {
      const all = await getAllMastery();
      const states: Record<string, MasteryStateName> = {};
      Object.keys(all).forEach((k) => { states[k] = getMasteryState(all[k]); });
      setGate(lessonGate(lesson.id, states));
    })();
  }, [lesson.id]);

  const toQ = (exs: any[]) => exs.map((e) => ({ id: e.id, promptAr: e.prompt, options: e.options.map(String), answer: String(e.answer), explanationAr: e.explanationAr }));
  async function masteryDone(ratio: number) {
    if (ratio >= 0.8) { setMasteryMsg(null); await onDone(ratio); }
    else if (ratio >= 0.6) setMasteryMsg('اقتربت! تدريب إضافي ثم أعد الاختبار بأسئلة جديدة.');
    else setMasteryMsg('لا بأس! راجع المثال المحلول وطريقة الكتاب، ثم جرّب من جديد.');
    if (ratio < 0.8) setPhase('learn');
  }

  if (gate && !gate.allowed) {
    const first = gate.missingRungs[0];
    return (
      <ScrollView style={s.wrap} contentContainerStyle={{ gap: spacing.md, paddingBottom: 40 }}>
        <ScreenHeader title={`${unit.emoji} ${lesson.title}`} instructionAr="خطوة تأسيسية أولًا" theme={WORLD_THEMES.curriculum} />
        <FarissVoiceBadge lessonId={lesson.id} />
        <BookImages lessonId={lesson.id} />
        <Card>
          <Text style={[s.h, { fontSize: 18 * scale }]}>🧮 قبل هذا الدرس، أتقن الأساس</Text>
          <Text style={{ fontSize: 15 * scale, color: colors.text, lineHeight: 26 }}>
            درس «{lesson.title}» يحتاج أولًا إلى: {gate.missingRungs.map((r: any) => r.titleAr).join('، ')}. أكملها بالترتيب وسيُفتح الدرس لك.
          </Text>
          {first ? (
            <PrimaryButton label={`▶ ابدأ: ${first.titleAr}`} onPress={() => router.push(first.practiceRoute as never)} />
          ) : null}
        </Card>
      </ScrollView>
    );
  }

  return (
    <ScrollView style={s.wrap} contentContainerStyle={{ gap: spacing.md, paddingBottom: 40 }}>
      <ScreenHeader title={`${unit.emoji} ${lesson.title}`} instructionAr="طريقة الكتاب: مثال محلول ثم تدريب ثم اختبار إتقان" theme={WORLD_THEMES.curriculum} />
      <FarissVoiceBadge lessonId={lesson.id} />
      <BookImages lessonId={lesson.id} />
      {masteryMsg ? <Card><Text style={{ fontSize: 15 * scale, color: colors.text, fontWeight: '700' }}>💪 {masteryMsg}</Text></Card> : null}
      <Card>
        <Text style={[s.h, { fontSize: 18 * scale }]}>📖 شرح الدرس</Text>
        <Text style={{ fontSize: 16 * scale, color: colors.text, lineHeight: 28 }}>{lesson.explanationAr}</Text>
        <LessonSoundButton text={lesson.explanationAr} label="اسمع شرح الدرس" scale={scale} speak={speak} />
        <Text style={[s.h, { fontSize: 16 * scale }]}>📗 طريقة الكتاب</Text>
        <Text style={{ fontSize: 15 * scale, color: colors.text, lineHeight: 26 }}>{lesson.methodAr}</Text>
        <LessonSoundButton text={lesson.methodAr} label="اسمع طريقة الكتاب" scale={scale} speak={speak} />
        <Text style={{ fontSize: 12 * scale, fontWeight: '700', color: colors.muted }}>🧪 مولّد — اعتماد فارس النهائي لاحقًا</Text>
        <Text style={[s.h, { fontSize: 16 * scale }]}>👀 التمثيل البصري</Text>
        <Text style={{ fontSize: 15 * scale, color: colors.text, lineHeight: 26 }}>{lesson.visualAr}</Text>
      </Card>
      <Card>
        <Text style={[s.h, { fontSize: 18 * scale }]}>✅ مثال محلول خطوة خطوة</Text>
        <Text style={{ fontSize: 16 * scale, fontWeight: '700', color: colors.text }}>{lesson.workedExample.promptAr}</Text>
        <LessonSoundButton text={lesson.workedExample.promptAr} label="اسمع المثال" scale={scale} speak={speak} />
        {lesson.workedExample.stepsAr.map((st: string, i: number) => (
          <Text key={i} style={{ fontSize: 15 * scale, color: colors.text, lineHeight: 26 }}>{i + 1}. {st}</Text>
        ))}
      </Card>
      {phase === 'learn' ? <PrimaryButton label="✏️ ابدأ التدريب" onPress={() => setPhase('practice')} /> : null}
      {phase === 'practice' ? (
        <Card>
          <Text style={[s.h, { fontSize: 18 * scale }]}>✏️ {lesson.practiceSets[setIdx].titleAr} من ٤</Text>
          <QuestionRunner key={setIdx} questions={toQ(lesson.practiceSets[setIdx].exercises)} scale={scale} skillId={lesson.skillId} speak={speak}
            onFinish={() => { if (setIdx + 1 < lesson.practiceSets.length) setSetIdx(setIdx + 1); else setPhase('mastery'); }} />
        </Card>
      ) : null}
      {phase === 'mastery' ? (
        <Card>
          <Text style={[s.h, { fontSize: 18 * scale }]}>🏆 اختبار الإتقان ({lesson.masteryTest.exercises.length} سؤالًا)</Text>
          <Text style={{ fontSize: 14 * scale, color: colors.muted }}>تحتاج إلى ٨٠٪ على الأقل لإكمال الدرس.</Text>
          <QuestionRunner key="mastery" questions={toQ(lesson.masteryTest.exercises)} scale={scale} skillId={lesson.skillId} speak={speak} onFinish={masteryDone} />
        </Card>
      ) : null}
      {finished ? <Text style={[s.done, { fontSize: 17 * scale }]}>🎉 أتقنت الدرس!</Text> : null}
      <Celebration show={celebrate} />
    </ScrollView>
  );
}

function WordProblems({ scale, speak, onDone, celebrate }: any) {
  const curriculumContent = useCurriculum();
  const ma = curriculumContent?.curriculumMath as any;
  const [idx, setIdx] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const wps = ma?.wordProblems ?? [];
  const w = wps[idx];
  async function answer(v: number) {
    if (picked !== null) return;
    setPicked(v);
    const ok = v === w.answer;
    if (ok) setScore(score + 1);
    await recordAttempt(w.skillId, ok, { independent: true, hintLevel: 0, errorType: ok ? undefined : 'comprehension' });
  }
  async function next() {
    setPicked(null);
    if (idx + 1 >= wps.length) { await markLessonDone('word-problems'); onDone(); }
    else setIdx(idx + 1);
  }
  return (
    <ScrollView style={s.wrap} contentContainerStyle={{ gap: spacing.md, paddingBottom: 40 }}>
      <ScreenHeader title="🧮 مسائل لفظية من المنهج" instructionAr="اقرأ المسألة وفكر ثم اختر الإجابة" theme={WORLD_THEMES.curriculum} />
      <Card>
        <Text style={[s.h, { fontSize: 18 * scale }]}>مسألة {Math.min(idx + 1, wps.length)}/{wps.length}</Text>
        {idx < wps.length ? (
          <>
            <Text style={{ fontSize: 17 * scale, color: colors.text, lineHeight: 28 }}>{w.textAr}</Text>
            <LessonSoundButton text={w.textAr} label="اسمع المسألة" scale={scale} speak={speak} />
            {w.options.map((o: number) => (
              <ChoiceButton key={o} label={String(o)} state={picked === o ? (o === w.answer ? 'correct' : 'wrong') : picked !== null && o === w.answer ? 'correct' : 'idle'} onPress={() => answer(o)} />
            ))}
            {picked !== null ? <PrimaryButton label={idx + 1 >= wps.length ? 'أنهِ 🏆' : 'المسألة التالية'} onPress={next} /> : null}
          </>
        ) : <Text style={{ fontSize: 16 * scale, color: colors.text }}>نتيجتك: {score}/{wps.length}</Text>}
      </Card>
      <Celebration show={celebrate} />
    </ScrollView>
  );
}

const s = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: colors.bg, padding: spacing.lg },
  row: { flexDirection: 'row', gap: spacing.sm },
  chip: { minHeight: MIN_TOUCH, backgroundColor: '#CCFBF1', borderWidth: 2, borderColor: '#0F766E', borderRadius: radii.chip, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14 },
  chipText: { fontWeight: '700', color: colors.text, fontSize: 15 },
  h: { fontWeight: '800', color: colors.text },
  vocabRow: { flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start', minHeight: MIN_TOUCH, paddingVertical: 6, borderTopWidth: 1, borderTopColor: colors.border },
  input: { borderWidth: 2, borderColor: colors.border, borderRadius: radii.card, padding: 12, minHeight: 80, textAlign: 'right', fontSize: 16, color: colors.text, backgroundColor: colors.card },
  done: { fontWeight: '800', color: '#0F766E', textAlign: 'center' },
  soundBtn: { minHeight: MIN_TOUCH, minWidth: 160, alignSelf: 'flex-start', alignItems: 'center', justifyContent: 'center', borderRadius: radii.button, backgroundColor: colors.sky, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm },
});
