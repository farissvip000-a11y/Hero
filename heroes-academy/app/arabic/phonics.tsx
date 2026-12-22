import { useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import { colors, spacing } from '../../src/theme/colors';
import { ScreenHeader, ChoiceButton, HintBox, PrimaryButton, Card, BidiText, SkillStateBadge } from '../../src/components/ui';
import { useTextScale, useSpeak } from '../../src/components/hooks';
import { recordAttempt, computeReward, grantReward, getAllMastery, getMasteryState, type MasteryStateName } from '../../src/components/engineAdapter';
import { classifyArabicError } from '../../src/components/contentAdapter';
import type { PhonicsStage } from '../../src/components/contentHeavy';
import { useHeavyContent } from '../../src/components/useHeavy';
import { useEffect } from 'react';
import Celebration from '../../src/components/Celebration';

export default function ArabicPhonics() {
  const scale = useTextScale();
  const speak = useSpeak();
  const heavy = useHeavyContent();
  const stages = useMemo(() => heavy?.getArabicPhonicsStages() ?? [], [heavy]);
  const [stage, setStage] = useState<PhonicsStage | null>(null);
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [hintLevel, setHintLevel] = useState(0);
  const [score, setScore] = useState(0);
  const [states, setStates] = useState<Record<string, MasteryStateName>>({});
  useEffect(() => { (async () => { const all = await getAllMastery(); const out: Record<string, MasteryStateName> = {}; stages.forEach((st) => { out[st.skillId] = getMasteryState(all[st.skillId]); }); setStates(out); })(); }, [stages, stage]);
  const drill = stage?.drills[i % Math.max(stage.drills.length, 1)];

  async function answer(v: string) {
    if (!stage || !drill || picked) return;
    const correct = v === drill.answer;
    setPicked(v);
    await recordAttempt(stage.skillId, correct, {
      independent: hintLevel === 0, hintLevel,
      errorType: !correct && drill.answer.length === 1 && v.length === 1 ? classifyArabicError(drill.answer, v) : !correct ? 'letter-substitution' : undefined,
    });
    if (correct) {
      setScore(score + 1);
      const r = computeReward({ base: 10, independent: hintLevel === 0, hintLevel });
      await grantReward(r);
      speak.successFeedback();
    } else speak.gentleFeedback();
  }
  if (!stage) return (
    <ScrollView contentContainerStyle={s.wrap}>
      <ScreenHeader title="🔊 الصوتيات وفك الرموز" instructionAr="نتعلم أصوات الحروف ودمج المقاطع لنقرأ كلمات جديدة بأنفسنا" />
      {stages.map((st) => (
        <Card key={st.id}>
          <Text style={{ fontSize: 20 * scale, fontWeight: '800', color: colors.text }}>{st.titleAr}</Text>
          <Text style={{ fontSize: 15 * scale, color: colors.muted }}>{st.descriptionAr} — {st.drills.length} تدريبات</Text>
          {st.exposureLabelAr ? <Text style={{ fontSize: 13 * scale, color: colors.muted }}>🎧 {st.exposureLabelAr} — نسمع الكلمات كاملة قبل فكّها</Text> : null}
          {states[st.skillId] && <SkillStateBadge state={states[st.skillId]} />}
          <PrimaryButton label="ابدأ التدريب" onPress={() => { setStage(st); setI(0); setPicked(null); setScore(0); }} />
        </Card>
      ))}
    </ScrollView>
  );
  const done = i >= stage.drills.length;
  return (
    <ScrollView contentContainerStyle={s.wrap}>
      <ScreenHeader title={stage.titleAr} instructionAr={stage.descriptionAr} onBack={() => setStage(null)} />
      {done ? (
        <Card>
          <Celebration show />
          <Text style={{ fontSize: 20 * scale, fontWeight: '800', color: colors.text, textAlign: 'center' }}>أنهيت المرحلة! أجبت صحيحًا {score} من {stage.drills.length} 🎉</Text>
          <PrimaryButton label="مراحل الصوتيات" onPress={() => setStage(null)} />
          <PrimaryButton label="العب المرحلة من جديد" color={colors.green} onPress={() => { setI(0); setScore(0); setPicked(null); }} />
        </Card>
      ) : drill && (
        <Card>
          <Text style={{ fontSize: 14 * scale, color: colors.muted }}>التدريب {i + 1} من {stage.drills.length}</Text>
          <BidiText style={{ fontSize: 22 * scale, fontWeight: '800', color: colors.text, textAlign: 'center' }}>{drill.promptAr}</BidiText>
          {drill.audioText && <PrimaryButton label="🔊 اسمع" color={colors.sky} onPress={() => speak.speakArabic(drill.audioText as string)} />}
          <View style={s.row}>
            {drill.options.map((o) => (
              <ChoiceButton key={o} label={o} big state={picked === o ? (o === drill.answer ? 'correct' : 'wrong') : picked && o === drill.answer ? 'correct' : 'idle'} onPress={() => answer(o)} />
            ))}
          </View>
          <HintBox resetKey={drill.id + i} ctx={{ prompt: drill.promptAr, answer: drill.answer, skillId: stage.skillId, exampleAr: drill.hintAr }} onHintLevelChange={setHintLevel} />
          {picked && (
            <>
              <Text style={{ fontSize: 17 * scale, fontWeight: '800', color: colors.text, textAlign: 'center' }}>{picked === drill.answer ? '🎉 صحيح يا بطل!' : `💪 الإجابة الصحيحة: ${drill.answer}`}</Text>
              <PrimaryButton label="التدريب التالي" color={colors.green} onPress={() => { setI(i + 1); setPicked(null); setHintLevel(0); }} />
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
});
