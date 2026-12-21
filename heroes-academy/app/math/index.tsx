import { useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { content } from '../../src/content';
import { colors, spacing, WORLD_THEMES } from '../../src/theme/colors';
import { ScreenHeader, ChoiceButton, HintBox, PrimaryButton, Card, BidiText, SkillStateBadge } from '../../src/components/ui';
import { useTextScale, useSpeak } from '../../src/components/hooks';
import { hasClipForText } from '../../src/audio/speak';
import {
  generateMathExercise, classifyMathError, recordAttempt, computeReward, grantReward,
  getAllMastery, getMasteryState, MATH_ERROR_LABELS_AR, type MathExerciseGen,
  MATH_COVERAGE, generateDeepMathExercise, classifyDeepMathError, prerequisiteForError, deepMasteryEvidence,
  DEEP_SUBSKILL_TO_SKILL, DEEP_DOMAIN_LABELS_AR, DEEP_ERROR_LABELS_AR, plainErrorExplanation,
  getDueDelayedTests, scheduleDelayedTests, completeDelayedTest,
  type DeepAttemptEvidence, type DeepMathErrorKind, type DelayedReadingRecord,
} from '../../src/components/engineAdapter';
import { skillsForDomain, skillTitle, getWordProblems, getSkill, genSkillFor, realSkillForGen, type WordProblem } from '../../src/components/contentAdapter';
import Celebration from '../../src/components/Celebration';

type Mode = 'staged' | 'word' | 'extra' | 'deep';
const OP_LABELS: Record<string, string> = { '+': 'جمع ➕', '-': 'طرح ➖', '×': 'ضرب ✖️', '÷': 'قسمة ➗' };

export default function MathWorld() {
  const params = useLocalSearchParams<{ skill?: string }>();
  const scale = useTextScale();
  const speak = useSpeak();
  const skills = useMemo(() => skillsForDomain('math'), []);
  const [mode, setMode] = useState<Mode>('staged');
  const [skillId, setSkillId] = useState<string>(params.skill && skills.some((x) => x.id === params.skill) ? params.skill : 'math-counting');
  const [seed, setSeed] = useState(7);
  const [difficulty, setDifficulty] = useState(1);
  const [picked, setPicked] = useState<number | null>(null);
  const [hintLevel, setHintLevel] = useState(0);
  const [score, setScore] = useState(0);
  const [errorStreak, setErrorStreak] = useState<{ type: string; count: number }>({ type: '', count: 0 });
  const [lastError, setLastError] = useState('');
  // مسائل لفظية
  const wordProblems = useMemo(getWordProblems, []);
  const [wpIdx, setWpIdx] = useState(0);
  const [wpStep, setWpStep] = useState(0);
  const [wpOp, setWpOp] = useState<string | null>(null);
  const [wpPicked, setWpPicked] = useState<number | null>(null);
  // تدريب إضافي
  const [extraIdx, setExtraIdx] = useState(0);
  const [extraPicked, setExtraPicked] = useState<number | null>(null);
  // تحدي الفهم (رياضيات عميقة)
  const [deepSubskill, setDeepSubskill] = useState('word-problems-deep');
  const [deepSeed, setDeepSeed] = useState(5);
  const [deepDiff, setDeepDiff] = useState<1 | 2 | 3>(1);
  const [deepPicked, setDeepPicked] = useState<number | null>(null);
  const [deepReason, setDeepReason] = useState<string | null>(null);
  const [deepDone, setDeepDone] = useState(false);
  const [deepErrorKind, setDeepErrorKind] = useState<DeepMathErrorKind | null>(null);
  const [deepSession, setDeepSession] = useState<DeepAttemptEvidence[]>([]);
  const [deepDue, setDeepDue] = useState<DelayedReadingRecord[]>([]);
  const [deepTest, setDeepTest] = useState<{ skillId: string; stage: 7 | 30; idx: number; correct: number } | null>(null);
  useEffect(() => { (async () => setDeepDue((await getDueDelayedTests()).filter((d) => d.skillId.startsWith('deep:'))))(); }, [mode]);
  const deepEx = useMemo(() => generateDeepMathExercise(deepTest ? deepTest.skillId.replace('deep:', '') : deepSubskill, deepDiff, deepSeed), [deepSubskill, deepDiff, deepSeed, deepTest]);
  const deepGroups = useMemo(() => {
    const groups = new Map<string, typeof MATH_COVERAGE>();
    for (const sub of MATH_COVERAGE) {
      const list = groups.get(sub.domain) ?? [];
      list.push(sub);
      groups.set(sub.domain, list);
    }
    return [...groups.entries()];
  }, []);
  async function submitDeep() {
    if (deepPicked === null || deepDone) return;
    if (deepEx.reasonOptions && deepReason === null) return;
    const answerOk = deepPicked === deepEx.answer;
    const reasonOk = !deepEx.correctReason || deepReason === deepEx.correctReason;
    const ok = answerOk && reasonOk;
    const kind = ok ? null : classifyDeepMathError(deepEx, deepPicked, deepReason ?? undefined);
    setDeepErrorKind(kind);
    setDeepDone(true);
    const realSkill = DEEP_SUBSKILL_TO_SKILL[deepEx.subskillId] ?? 'math-word-problems';
    await recordAttempt(realSkill, ok, { independent: true, hintLevel: 0, errorType: kind ?? undefined });
    const nextSession = [...deepSession, { subskillId: deepEx.subskillId, type: deepEx.type, correct: ok, independent: true }];
    setDeepSession(nextSession);
    if (ok) { const r = computeReward({ base: 15, independent: true, hintLevel: 0 }); await grantReward(r); speak.successFeedback(); }
    else speak.gentleFeedback();
    if (deepTest) {
      const correct = deepTest.correct + (ok ? 1 : 0);
      if (deepTest.idx + 1 >= 3) {
        await completeDelayedTest(deepTest.skillId, deepTest.stage, correct >= 2);
        setDeepTest(null);
        setDeepDue((await getDueDelayedTests()).filter((d) => d.skillId.startsWith('deep:')));
      } else setDeepTest({ ...deepTest, idx: deepTest.idx + 1, correct });
    } else if (nextSession.filter((a) => a.subskillId === deepEx.subskillId && a.correct).length >= 3) {
      await scheduleDelayedTests(`deep:${deepEx.subskillId}`, new Date().toISOString());
    }
  }
  function nextDeep() { setDeepSeed(deepSeed + 17); setDeepPicked(null); setDeepReason(null); setDeepDone(false); setDeepErrorKind(null); }

  useEffect(() => {
    (async () => {
      const all = await getAllMastery();
      const state = getMasteryState(all[skillId]);
      setDifficulty(state === 'stable-mastered' || state === 'temp-mastered' ? 3 : state === 'learning' && (all[skillId]?.attempts ?? 0) >= 6 ? 2 : 1);
    })();
  }, [skillId]);

  const ex: MathExerciseGen = useMemo(() => generateMathExercise(genSkillFor(skillId), difficulty, seed), [skillId, difficulty, seed]);
  const wp: WordProblem = wordProblems[wpIdx % wordProblems.length];
  const extra = content.mathExercises[extraIdx % content.mathExercises.length];
  const remedial = errorStreak.count >= 3 ? getSkill(skillId)?.prerequisites[0] : undefined;

  async function answerStaged(v: number) {
    if (picked !== null) return;
    setPicked(v);
    const ok = v === ex.answer;
    const errType = !ok ? classifyMathError(ex, v) : undefined;
    await recordAttempt(skillId, ok, { independent: hintLevel === 0, hintLevel, errorType: errType });
    if (ok) {
      setScore(score + 1); setErrorStreak({ type: '', count: 0 }); setLastError('');
      const r = computeReward({ base: 10, independent: hintLevel === 0, hintLevel }); await grantReward(r); speak.successFeedback();
    } else {
      speak.gentleFeedback();
      setLastError(errType ?? '');
      setErrorStreak((prev) => (prev.type === errType ? { type: errType as string, count: prev.count + 1 } : { type: errType as string, count: 1 }));
    }
  }
  async function answerWord(v: number) {
    if (wpPicked !== null) return;
    setWpPicked(v);
    const ok = v === wp.answer;
    const opOk = wpOp === wp.op;
    await recordAttempt(wp.skillId, ok, { independent: hintLevel === 0 && opOk, hintLevel, errorType: !ok ? (opOk ? 'calculation' : 'word-problem') : undefined });
    if (ok) { const r = computeReward({ base: 15, independent: hintLevel === 0 && opOk, hintLevel }); await grantReward(r); speak.successFeedback(); }
    else speak.gentleFeedback();
  }
  async function answerExtra(v: number) {
    if (extraPicked !== null) return;
    setExtraPicked(v);
    const ok = v === extra.answer;
    await recordAttempt(realSkillForGen(extra.skill), ok, { independent: true, hintLevel: 0 });
    if (ok) { const r = computeReward({ base: 8, independent: true, hintLevel: 0 }); await grantReward(r); }
  }
  const stageLabel = ex.stage === 'concrete' ? 'مرحلة المحسوس 🍎' : ex.stage === 'pictorial' ? 'مرحلة الصور 🖼️' : 'مرحلة الأرقام 🔢';

  return (
    <ScrollView contentContainerStyle={s.wrap}>
      <ScreenHeader title="🔢 مدينة الأرقام" instructionAr="تدرّب خطوة خطوة: أشياء، صور، ثم أرقام" theme={WORLD_THEMES.math} />
      <View style={s.row}>
        <ChoiceButton label="تدريب متدرج" state={mode === 'staged' ? 'selected' : 'idle'} onPress={() => setMode('staged')} />
        <ChoiceButton label="مسائل لفظية" state={mode === 'word' ? 'selected' : 'idle'} onPress={() => setMode('word')} />
        <ChoiceButton label="🧠 تحدي الفهم" state={mode === 'deep' ? 'selected' : 'idle'} onPress={() => setMode('deep')} />
        <ChoiceButton label="تدريب إضافي" state={mode === 'extra' ? 'selected' : 'idle'} onPress={() => setMode('extra')} />
      </View>

      {mode === 'staged' && (
        <>
          {/* Question first (button audit B/P): the skill wall buried the
              exercise below the fold on phones. Picker is one scroll row. */}
          <Card>
            <Text style={{ fontSize: 14 * scale, color: colors.muted }}>{stageLabel} — نقاط الجلسة: {score}</Text>
            {ex.visual ? <Text style={{ fontSize: 22 * scale, textAlign: 'center' }}>{ex.visual}</Text> : null}
            <BidiText style={{ fontSize: 27 * scale, fontWeight: '800', color: colors.text, textAlign: 'center' }}>{ex.prompt}</BidiText>
            <PrimaryButton label={hasClipForText(ex.prompt) ? "🔊 اسمع السؤال" : "🔇 الصوت قيد التسجيل"} disabled={!hasClipForText(ex.prompt)} color={colors.sky} onPress={() => speak.speakArabic(ex.prompt.replace('؟', ''))} />
            <View style={s.choicesGrid}>
              {ex.options.map((o) => (
                <View key={o} style={s.choiceCell}>
                  <ChoiceButton label={String(o)} big state={picked === o ? (o === ex.answer ? 'correct' : 'wrong') : picked !== null && o === ex.answer ? 'correct' : 'idle'} onPress={() => answerStaged(o)} />
                </View>
              ))}
            </View>
            <HintBox resetKey={ex.id} ctx={{ prompt: ex.prompt, answer: String(ex.answer), skillId, exampleAr: ex.meta?.b !== undefined && ex.meta?.op ? `جرّب بأعداد أصغر: ${Math.max(1, ex.meta.a - 1)} ${ex.meta.op} ${Math.max(1, ex.meta.b - 1)}` : undefined }} onHintLevelChange={setHintLevel} />
            {picked !== null && (
              <>
                <Celebration show={picked === ex.answer} />
                <Text style={{ fontSize: 17 * scale, fontWeight: '800', color: colors.text, textAlign: 'center' }}>
                  {picked === ex.answer ? '🎉 صحيح يا بطل!' : `💪 الإجابة الصحيحة ${ex.answer}${lastError ? ` — انتبه: ${MATH_ERROR_LABELS_AR[lastError] ?? ''}` : ''}`}
                </Text>
                <PrimaryButton label="سؤال جديد" color={colors.green} onPress={() => { setSeed(seed + 13); setPicked(null); setHintLevel(0); }} />
              </>
            )}
          </Card>
          <Text style={{ fontSize: 16 * scale, fontWeight: '800', color: colors.text }}>اختر مهارة للتدريب:</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.skillScroll}>
            {skills.map((sk) => (
              <ChoiceButton key={sk.id} label={sk.titleAr} state={skillId === sk.id ? 'selected' : 'idle'} onPress={() => { setSkillId(sk.id); setSeed(seed + 1); setPicked(null); setHintLevel(0); setErrorStreak({ type: '', count: 0 }); }} />
            ))}
          </ScrollView>
          {remedial && (
            <Card>
              <Text style={{ fontSize: 18 * scale, fontWeight: '800', color: colors.text }}>💡 لنتقوَّ أولًا في مهارة سابقة</Text>
              <Text style={{ fontSize: 15 * scale, color: colors.muted }}>لاحظنا تكرار خطأ «{MATH_ERROR_LABELS_AR[errorStreak.type] ?? errorStreak.type}». تدريب قصير على «{skillTitle(remedial)}» سيساعدك كثيرًا.</Text>
              <PrimaryButton label={`تدرّب على ${skillTitle(remedial)}`} color={colors.orange} onPress={() => { setSkillId(remedial); setSeed(seed + 3); setPicked(null); setErrorStreak({ type: '', count: 0 }); }} />
            </Card>
          )}
        </>
      )}

      {mode === 'word' && wp && (
        <Card>
          <Text style={{ fontSize: 14 * scale, color: colors.muted }}>مسألة {wpIdx + 1} من {wordProblems.length} — مهارة: {skillTitle(wp.skillId)}</Text>
          <BidiText style={{ fontSize: 20 * scale, fontWeight: '700', color: colors.text }}>{wp.textAr}</BidiText>
          <PrimaryButton label="🔊 اسمع المسألة" color={colors.sky} onPress={() => speak.speakArabic(wp.textAr)} />
          <Text style={{ fontSize: 17 * scale, fontWeight: '800', color: colors.violet }}>الخطوة {Math.min(wpStep + 1, 4)}: {wp.stepsAr[Math.min(wpStep, 3)]}</Text>
          {wpStep === 0 && <PrimaryButton label="فهمت المطلوب" onPress={() => setWpStep(1)} />}
          {wpStep === 1 && <PrimaryButton label={`الأعداد هي ${wp.a} و ${wp.b} — تابع`} onPress={() => setWpStep(2)} />}
          {wpStep === 2 && (
            <View style={s.row}>
              {Object.entries(OP_LABELS).map(([op, label]) => (
                <ChoiceButton key={op} label={label} state={wpOp === op ? (op === wp.op ? 'correct' : 'wrong') : 'idle'} onPress={() => { setWpOp(op); if (op === wp.op) setWpStep(3); }} />
              ))}
              {wpOp && wpOp !== wp.op && <Text style={{ fontSize: 15 * scale, color: colors.text }}>فكّر: هل نجمع أم نطرح أم نضرب أم نقسم؟ جرّب عملية أخرى</Text>}
            </View>
          )}
          {wpStep === 3 && (
            <>
              <View style={s.row}>
                {[wp.answer, ...wp.distractors].filter((v, idx, arr) => arr.indexOf(v) === idx).map((o) => (
                  <ChoiceButton key={o} label={String(o)} big state={wpPicked === o ? (o === wp.answer ? 'correct' : 'wrong') : wpPicked !== null && o === wp.answer ? 'correct' : 'idle'} onPress={() => answerWord(o)} />
                ))}
              </View>
              <HintBox resetKey={wp.id} ctx={{ prompt: wp.textAr, answer: String(wp.answer), skillId: wp.skillId, exampleAr: `احسب: ${wp.a} ${wp.op} ${wp.b}` }} onHintLevelChange={setHintLevel} />
              {wpPicked !== null && (
                <>
                  <Celebration show={wpPicked === wp.answer} />
                  <Text style={{ fontSize: 17 * scale, fontWeight: '800', color: colors.text, textAlign: 'center' }}>{wpPicked === wp.answer ? '🎉 حللت المسألة يا بطل!' : `💪 الحل: ${wp.a} ${wp.op} ${wp.b} = ${wp.answer}`}</Text>
                  <PrimaryButton label="مسألة جديدة" color={colors.green} onPress={() => { setWpIdx(wpIdx + 1); setWpStep(0); setWpOp(null); setWpPicked(null); setHintLevel(0); }} />
                </>
              )}
            </>
          )}
        </Card>
      )}

      {mode === 'deep' && (
        <>
          {deepDue.length > 0 && !deepTest && (
            <Card>
              <Text style={{ fontSize: 17 * scale, fontWeight: '800', color: colors.text }}>📅 اختبار تذكّر مستحق</Text>
              <Text style={{ fontSize: 14 * scale, color: colors.muted }}>ثلاثة أسئلة قصيرة للتأكد أن الفهم ما زال ثابتًا بعد {deepDue[0].stage} أيام.</Text>
              <PrimaryButton label="ابدأ اختبار التذكّر" color={colors.orange} onPress={() => { setDeepTest({ skillId: deepDue[0].skillId, stage: deepDue[0].stage, idx: 0, correct: 0 }); nextDeep(); }} />
            </Card>
          )}
          {!deepTest && deepGroups.map(([domain, subs]) => (
            <View key={domain} style={{ gap: spacing.sm }}>
              <Text style={{ fontSize: 16 * scale, fontWeight: '800', color: colors.violet }}>{DEEP_DOMAIN_LABELS_AR[domain] ?? domain}</Text>
              <View style={s.row}>
                {subs.map((sub) => (
                  <ChoiceButton key={sub.id} label={sub.titleAr} state={deepSubskill === sub.id ? 'selected' : 'idle'} onPress={() => { setDeepSubskill(sub.id); nextDeep(); }} />
                ))}
              </View>
            </View>
          ))}
          <View style={s.row}>
            {([1, 2, 3] as const).map((d) => (
              <ChoiceButton key={d} label={d === 1 ? 'سهل' : d === 2 ? 'متوسط' : 'صعب'} state={deepDiff === d ? 'selected' : 'idle'} onPress={() => { setDeepDiff(d); nextDeep(); }} />
            ))}
          </View>
          <Card>
            <Text style={{ fontSize: 14 * scale, color: colors.muted }}>
              {deepTest ? `اختبار تذكّر — سؤال ${deepTest.idx + 1} من 3` : `تحدي الفهم — ${MATH_COVERAGE.find((x) => x.id === deepEx.subskillId)?.titleAr ?? ''}`}
            </Text>
            {deepEx.visual ? <Text style={{ fontSize: 24 * scale, textAlign: 'center' }}>{deepEx.visual}</Text> : null}
            <BidiText style={{ fontSize: 21 * scale, fontWeight: '800', color: colors.text, textAlign: 'center' }}>{deepEx.promptAr}</BidiText>
            <PrimaryButton label={hasClipForText(deepEx.promptAr) ? "🔊 اسمع السؤال" : "🔇 الصوت قيد التسجيل"} disabled={!hasClipForText(deepEx.promptAr)} color={colors.sky} onPress={() => speak.speakArabic(deepEx.promptAr)} />
            <Text style={{ fontSize: 15 * scale, fontWeight: '700', color: colors.violet }}>1) اختر الإجابة</Text>
            <View style={s.row}>
              {deepEx.options.map((o) => (
                <ChoiceButton key={o} label={String(o)} big state={deepDone && deepPicked === o ? (o === deepEx.answer ? 'correct' : 'wrong') : deepDone && o === deepEx.answer ? 'correct' : deepPicked === o ? 'selected' : 'idle'} onPress={() => { if (!deepDone) setDeepPicked(o); }} />
              ))}
            </View>
            {deepEx.reasonOptions && (
              <>
                <Text style={{ fontSize: 15 * scale, fontWeight: '700', color: colors.violet }}>2) لماذا اخترت هذه العملية؟</Text>
                <View style={{ gap: spacing.sm }}>
                  {deepEx.reasonOptions.map((r) => (
                    <ChoiceButton key={r} label={r} state={deepDone && deepReason === r ? (r === deepEx.correctReason ? 'correct' : 'wrong') : deepDone && r === deepEx.correctReason ? 'correct' : deepReason === r ? 'selected' : 'idle'} onPress={() => { if (!deepDone) setDeepReason(r); }} />
                  ))}
                </View>
              </>
            )}
            {!deepDone && (
              <PrimaryButton label="تحقق من إجابتي" color={colors.green} onPress={submitDeep} accessibilityHint={deepEx.reasonOptions ? 'اختر الإجابة والسبب أولًا' : 'اختر الإجابة أولًا'} />
            )}
            {deepDone && (
              <>
                <Celebration show={deepPicked === deepEx.answer && (!deepEx.correctReason || deepReason === deepEx.correctReason)} />
                <Text style={{ fontSize: 17 * scale, fontWeight: '800', color: colors.text, textAlign: 'center' }}>
                  {deepPicked === deepEx.answer && (!deepEx.correctReason || deepReason === deepEx.correctReason)
                    ? '🎉 فهمت وحللت يا بطل!'
                    : `💪 الإجابة الصحيحة ${deepEx.answer}${deepEx.correctReason ? ` — والسبب: ${deepEx.correctReason}` : ''}`}
                </Text>
                {deepErrorKind && (
                  <>
                    <Text style={{ fontSize: 15 * scale, color: colors.text }}>نوع الخطأ: {DEEP_ERROR_LABELS_AR[deepErrorKind]}</Text>
                    <Text style={{ fontSize: 14 * scale, color: colors.muted }}>{plainErrorExplanation(deepErrorKind)}</Text>
                    <PrimaryButton label={`تدرّب أولًا على: ${MATH_COVERAGE.find((x) => x.id === prerequisiteForError(deepEx.subskillId, deepErrorKind))?.titleAr ?? ''}`} color={colors.orange}
                      onPress={() => { setDeepSubskill(prerequisiteForError(deepEx.subskillId, deepErrorKind)); setDeepTest(null); nextDeep(); }} />
                  </>
                )}
                {deepEx.stepsAr.map((st) => <Text key={st} style={{ fontSize: 15 * scale, color: colors.text }}>• {st}</Text>)}
                <PrimaryButton label="تحدٍّ جديد" color={colors.green} onPress={nextDeep} />
              </>
            )}
          </Card>
          {deepSession.length > 0 && (
            <Card>
              <Text style={{ fontSize: 15 * scale, color: colors.text }}>
                أدلة فهمك في هذه الجلسة: {deepMasteryEvidence(deepSession.filter((a) => a.subskillId === deepEx.subskillId)).distinctTypes} أنواع أسئلة
                {deepMasteryEvidence(deepSession.filter((a) => a.subskillId === deepEx.subskillId)).hasTransfer ? ' — وفيها تطبيق في موقف جديد ✓' : ''}
              </Text>
              <Text style={{ fontSize: 13 * scale, color: colors.muted }}>الإتقان الحقيقي يحتاج أنواعًا متنوعة ونجاحًا بعد أيام، لا مجموعة واحدة.</Text>
            </Card>
          )}
        </>
      )}

      {mode === 'extra' && extra && (
        <Card>
          <Text style={{ fontSize: 14 * scale, color: colors.muted }}>تدريب إضافي مختلط من {content.mathExercises.length} تمرينًا — مهارة: {skillTitle(extra.skill)}</Text>
          {extra.visual && extra.visual !== '—' ? <Text style={{ fontSize: 22 * scale, textAlign: 'center' }}>{extra.visual}</Text> : null}
          <BidiText style={{ fontSize: 24 * scale, fontWeight: '800', color: colors.text, textAlign: 'center' }}>{extra.prompt}</BidiText>
          <View style={s.row}>
            {extra.options.map((o) => (
              <ChoiceButton key={o} label={String(o)} big state={extraPicked === o ? (o === extra.answer ? 'correct' : 'wrong') : extraPicked !== null && o === extra.answer ? 'correct' : 'idle'} onPress={() => answerExtra(o)} />
            ))}
          </View>
          {extraPicked !== null && (
            <>
              <Text style={{ fontSize: 17 * scale, fontWeight: '800', color: colors.text, textAlign: 'center' }}>{extraPicked === extra.answer ? '🎉 صحيح!' : `💪 الإجابة الصحيحة: ${extra.answer}`}</Text>
              <PrimaryButton label="التالي" color={colors.green} onPress={() => { setExtraIdx(extraIdx + 1); setExtraPicked(null); }} />
            </>
          )}
        </Card>
      )}
    </ScrollView>
  );
}
const s = StyleSheet.create({
  wrap: { padding: spacing.lg, gap: spacing.md, backgroundColor: colors.bg, flexGrow: 1 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, justifyContent: 'center' },
  choicesGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  choiceCell: { flexBasis: '47%', flexGrow: 1 },
  skillScroll: { flexDirection: 'row', gap: spacing.sm, paddingVertical: 4 },
});
