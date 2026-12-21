import { useState, type ReactNode } from 'react';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import { router } from 'expo-router';
import { colors, spacing } from '../theme/colors';
import { ScreenHeader, ChoiceButton, HintBox, ProgressDots, ConfirmExit, PrimaryButton, Card, BidiText } from './ui';
import { hasClipForText } from '../audio/speak';
import { useTextScale, useSpeak, logSpeakFailure } from './hooks';
import { prefetchLessonAudio } from '../audio/speak';
import {
  createLessonProgress, currentStage, recordStageResult, canAdvance, advanceLesson, testPassed, resetStage, STAGE_LABELS_AR,
  recordAttempt, recordIndependentTest, computeReward, grantReward, XP, recordActivityType, type LessonProgress,
} from './engineAdapter';
import Celebration from './Celebration';
import Hero from './Hero';
import { useEffect } from 'react';

export interface LessonItem {
  id: string; promptAr: string; options: string[]; answer: string;
  audioText?: string; audioEnglish?: boolean; visual?: string; hintExampleAr?: string;
  errorTypeFor?: (chosen: string) => string | undefined;
}

export default function LessonRunner({ skillId, alsoSkillId, titleAr, instructionAr, concept, example, guided, semi, independent, test, remedialRoute, remedialTitleAr, onExit }: {
  skillId: string; alsoSkillId?: string; titleAr: string; instructionAr: string;
  concept: ReactNode; example: ReactNode;
  guided: LessonItem[]; semi: LessonItem[]; independent: LessonItem[]; test: LessonItem[];
  remedialRoute?: string; remedialTitleAr?: string; onExit?: () => void;
}) {
  const scale = useTextScale();
  const speak = useSpeak();
  const [lp, setLp] = useState<LessonProgress>(createLessonProgress());
  const [itemIdx, setItemIdx] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [hintLevel, setHintLevel] = useState(0);
  const [failsOnItem, setFailsOnItem] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [confirmExit, setConfirmExit] = useState(false);
  const [rewardMsg, setRewardMsg] = useState('');
  const [testRecorded, setTestRecorded] = useState(false);
  const stage = currentStage(lp);
  const items: LessonItem[] = stage === 'guided' ? guided : stage === 'semi' ? semi : stage === 'independent' ? independent : stage === 'test' ? test : [];
  const item = items[itemIdx % Math.max(items.length, 1)];
  const stageResult = stage !== 'done' ? (lp.stageResults[stage] ?? { attempts: 0, correct: 0 }) : { attempts: 0, correct: 0 };
  const passed = testPassed(lp);
  const finished = stage === 'review' || stage === 'done';
  const testFailedPanel = stage === 'test' && stageResult.attempts >= 4 && !passed && !picked;

  function resetItemState() { setPicked(null); setHintLevel(0); setFailsOnItem(0); setRevealed(false); }
  async function choose(value: string) {
    if (!item || picked || stage === 'done') return;
    const correct = value === item.answer;
    setPicked(value);
    const independentFlag = (stage === 'independent' || stage === 'test') && hintLevel === 0 && !revealed;
    const opts = { independent: independentFlag, hintLevel, errorType: !correct ? item.errorTypeFor?.(value) : undefined };
    await recordAttempt(skillId, correct, opts);
    if (alsoSkillId) await recordAttempt(alsoSkillId, correct, opts);
    setLp((prev) => recordStageResult(prev, correct));
    if (correct) speak.successFeedback(); else { speak.gentleFeedback(); setFailsOnItem(failsOnItem + 1); }
  }
  function nextItem() { resetItemState(); setItemIdx(itemIdx + 1); }
  async function nextStage() {
    if (stage === 'test' && passed && !testRecorded) {
      const t = lp.stageResults.test ?? { attempts: 0, correct: 0 };
      await recordIndependentTest(skillId, t.correct, t.attempts);
      if (alsoSkillId) await recordIndependentTest(alsoSkillId, t.correct, t.attempts);
      const r = computeReward({ base: XP.mastery, independent: true, hintLevel: 0 });
      await grantReward(r);
      setRewardMsg(`🎉 أتقنت المهارة! +${r.xp} نقطة و${r.coins} عملة`);
      setTestRecorded(true);
    }
    setLp(advanceLesson(lp)); setItemIdx(0); resetItemState();
  }
  async function retryTest() {
    const t = lp.stageResults.test ?? { attempts: 0, correct: 0 };
    await recordIndependentTest(skillId, t.correct, t.attempts);
    if (alsoSkillId) await recordIndependentTest(alsoSkillId, t.correct, t.attempts);
    setLp(resetStage(lp, 'test')); setItemIdx(0); resetItemState();
  }
  useEffect(() => { void recordActivityType('lesson'); }, []);
  // Prefetch only this lesson's clips (bounded) so first plays are instant
  // and the lesson keeps working offline after this visit.
  useEffect(() => {
    if (!speak.soundOn) return;
    const texts = [...guided, ...semi, ...independent, ...test].map((i) => i.audioText);
    try { prefetchLessonAudio(texts); } catch (e) { logSpeakFailure(`lesson prefetch failed: ${e instanceof Error ? e.message : String(e)}`); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const exit = () => { setConfirmExit(false); (onExit ?? (() => router.back()))(); };
  const hintLocked = stage === 'independent' && failsOnItem < 2 && !picked;
  const showHint = stage === 'guided' || stage === 'semi' || stage === 'independent';

  return (
    <ScrollView contentContainerStyle={s.wrap}>
      <ScreenHeader title={titleAr} instructionAr={instructionAr} onBack={() => setConfirmExit(true)} />
      <Hero mood={picked ? (item && picked === item.answer ? 'happy' : 'encourage') : 'idle'} size={52} showLine={false} />
      <ProgressDots stageIndex={Math.min(lp.stageIndex, 6)} />
      {stage !== 'done' && <Text style={{ fontSize: 18 * scale, fontWeight: '800', color: colors.violet }}>{STAGE_LABELS_AR[stage]}</Text>}

      {stage === 'concept' && <>{concept}<PrimaryButton label="فهمت الفكرة، تابع" onPress={nextStage} /></>}
      {stage === 'example' && <>{example}<PrimaryButton label="جرّب بنفسك الآن" onPress={nextStage} /></>}

      {(stage === 'guided' || stage === 'semi' || stage === 'independent' || stage === 'test') && item && !testFailedPanel && (
        <Card>
          <Text style={{ fontSize: 14 * scale, color: colors.muted }}>أجبت صحيحًا {stageResult.correct} من {stageResult.attempts} — {stage === 'test' ? 'الاختبار يحتاج 4 أسئلة على الأقل بدقة 80%' : 'أكمل حتى يفتح زر المرحلة التالية'}</Text>
          {item.visual ? <Text style={{ fontSize: 24 * scale, textAlign: 'center' }}>{item.visual}</Text> : null}
          <BidiText style={{ fontSize: 22 * scale, fontWeight: '800', color: colors.text, textAlign: 'center' }}>{item.promptAr}</BidiText>
          {item.audioText && stage !== 'test' && (
            <PrimaryButton label={hasClipForText(item.audioText as string, item.audioEnglish ? 'en' : 'ar') ? "🔊 اسمع" : "🔇 الصوت قيد التسجيل"} disabled={!hasClipForText(item.audioText as string, item.audioEnglish ? 'en' : 'ar')} color={colors.sky} onPress={() => (item.audioEnglish ? speak.speakLessonEnglish(item.audioText as string) : speak.speakLessonArabic(item.audioText as string))} />
          )}
          <View style={s.row}>
            {item.options.map((o) => (
              <ChoiceButton key={o} label={o} big
                state={picked === o ? (o === item.answer ? 'correct' : 'wrong') : picked && o === item.answer ? 'correct' : 'idle'}
                onPress={() => choose(o)} />
            ))}
          </View>
          {showHint && (
            <HintBox key={`${stage}-${item.id}-${itemIdx}`} resetKey={`${stage}-${item.id}-${itemIdx}`}
              ctx={{ prompt: item.promptAr, answer: item.answer, skillId, exampleAr: item.hintExampleAr }}
              locked={hintLocked} lockedMessageAr="حاول بنفسك أولًا؛ ستظهر المساعدة بعد محاولتين"
              onHintLevelChange={setHintLevel} onReveal={() => setRevealed(true)} />
          )}
          {picked && (
            <>
              <Text style={{ fontSize: 18 * scale, fontWeight: '800', color: colors.text, textAlign: 'center' }}>
                {picked === item.answer ? '🎉 إجابة صحيحة يا بطل!' : `💪 محاولة جميلة! الإجابة الصحيحة: ${item.answer}`}
              </Text>
              <View style={s.row}>
                <PrimaryButton label="سؤال جديد" color={colors.green} onPress={nextItem} />
                {canAdvance(lp) && <PrimaryButton label={stage === 'test' ? 'عرض نتيجة الاختبار' : 'المرحلة التالية'} onPress={nextStage} />}
              </View>
            </>
          )}
          {!picked && canAdvance(lp) && stage !== 'test' && <PrimaryButton label="المرحلة التالية" onPress={nextStage} />}
        </Card>
      )}

      {testFailedPanel && (
        <Card>
          <Text style={{ fontSize: 20 * scale, fontWeight: '800', color: colors.text, textAlign: 'center' }}>خطوة جميلة! هذه المهارة تحتاج تدريبًا إضافيًا قصيرًا 💪</Text>
          <Text style={{ fontSize: 16 * scale, color: colors.muted, textAlign: 'center' }}>نتيجتك في الاختبار: {stageResult.correct} من {stageResult.attempts}. غالبًا نحتاج تقوية المهارة السابقة أولًا، ثم نعود.</Text>
          {remedialRoute && <PrimaryButton label={`تدرّب على: ${remedialTitleAr ?? 'المهارة السابقة'}`} color={colors.orange} onPress={() => router.push(remedialRoute as never)} />}
          <PrimaryButton label="أعد الاختبار من جديد" color={colors.green} onPress={retryTest} />
          <PrimaryButton label="أعد الدرس كاملًا" onPress={() => { setLp(createLessonProgress()); setItemIdx(0); resetItemState(); setTestRecorded(false); }} />
        </Card>
      )}

      {finished && (
        <Card>
          <Celebration show={passed} intensity="big" />
          <Text style={{ fontSize: 20 * scale, fontWeight: '800', color: colors.text, textAlign: 'center' }}>أحسنت يا بطل! أتقنت هذه المهارة ⭐</Text>
          {rewardMsg ? <Text style={{ fontSize: 16 * scale, color: colors.success, textAlign: 'center' }}>{rewardMsg}</Text> : null}
          <Text style={{ fontSize: 16 * scale, color: colors.muted, textAlign: 'center' }}>سنراجع هذه المهارة معًا بعد أيام لتثبت في ذاكرتك 🔁</Text>
          <PrimaryButton label="عودة" onPress={exit} />
        </Card>
      )}
      <ConfirmExit visible={confirmExit} onStay={() => setConfirmExit(false)} onExit={exit} />
    </ScrollView>
  );
}
const s = StyleSheet.create({
  wrap: { padding: spacing.lg, gap: spacing.md, backgroundColor: colors.bg, flexGrow: 1, alignItems: 'stretch' },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, justifyContent: 'center' },
});
