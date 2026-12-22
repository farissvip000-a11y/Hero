import { useState } from 'react';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import { content } from '../../src/content';
import { colors, spacing } from '../../src/theme/colors';
import { ScreenHeader, ChoiceButton, HintBox, PrimaryButton, Card } from '../../src/components/ui';
import { useTextScale, useSpeak } from '../../src/components/hooks';
import { recordAttempt, computeReward, grantReward } from '../../src/components/engineAdapter';
import { harakatSkillFor } from '../../src/components/contentAdapter';
import Celebration from '../../src/components/Celebration';

export default function Harakat() {
  const scale = useTextScale();
  const speak = useSpeak();
  const [open, setOpen] = useState<string | null>(null);
  const [exIdx, setExIdx] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [hintLevel, setHintLevel] = useState(0);
  const lesson = content.harakat.find((h) => h.id === open);
  const ex = lesson?.exercises[exIdx % Math.max(lesson.exercises.length, 1)];
  async function answer(v: string) {
    if (!lesson || !ex || picked) return;
    setPicked(v);
    const correct = v === ex.answer;
    await recordAttempt(harakatSkillFor(lesson), correct, { independent: hintLevel === 0, hintLevel });
    if (correct) { const r = computeReward({ base: 10, independent: hintLevel === 0, hintLevel }); await grantReward(r); speak.successFeedback(); }
    else speak.gentleFeedback();
  }
  if (lesson && ex) return (
    <ScrollView contentContainerStyle={s.wrap}>
      <ScreenHeader title={`${lesson.title} ${lesson.symbol}`} instructionAr={lesson.explanation} onBack={() => { setOpen(null); setPicked(null); setExIdx(0); }} />
      <Card>
        <Text style={{ fontSize: 17 * scale, color: colors.muted }}>{lesson.explanation}</Text>
        <View style={s.row}>{lesson.examples.map((e) => (
          <ChoiceButton key={e} label={`${e} 🔊`} onPress={() => speak.speakArabic(e)} />))}
        </View>
        <Text style={{ fontSize: 20 * scale, fontWeight: '800', color: colors.text }}>{ex.prompt}</Text>
        <View style={s.row}>{ex.options.map((o) => (
          <ChoiceButton key={o} label={o} big state={picked === o ? (o === ex.answer ? 'correct' : 'wrong') : picked && o === ex.answer ? 'correct' : 'idle'} onPress={() => answer(o)} />))}
        </View>
        <HintBox resetKey={`${lesson.id}-${exIdx}`} ctx={{ prompt: ex.prompt, answer: ex.answer, skillId: harakatSkillFor(lesson), exampleAr: lesson.examples[0] }} onHintLevelChange={setHintLevel} />
        {picked && <><Celebration show={picked === ex.answer} /><Text style={{ fontSize: 17 * scale, fontWeight: '800', color: colors.text, textAlign: 'center' }}>{picked === ex.answer ? '🎉 صحيح!' : `💪 الإجابة الصحيحة: ${ex.answer}`}</Text>
        <PrimaryButton label="تمرين آخر" color={colors.green} onPress={() => { setExIdx(exIdx + 1); setPicked(null); setHintLevel(0); }} /></>}
      </Card>
    </ScrollView>
  );
  return (
    <ScrollView contentContainerStyle={s.wrap}>
      <ScreenHeader title="✨ الحركات والمد والتنوين" instructionAr="اختر درسًا لتتعلم الحركات والمدود والسكون والشدة" />
      {content.harakat.map((h) => (
        <Card key={h.id}>
          <Text style={{ fontSize: 19 * scale, fontWeight: '800', color: colors.text }}>{h.title} — {h.symbol}</Text>
          <Text style={{ fontSize: 15 * scale, color: colors.muted }}>{h.explanation}</Text>
          <PrimaryButton label="ابدأ الدرس" onPress={() => { setOpen(h.id); setExIdx(0); setPicked(null); }} />
        </Card>
      ))}
    </ScrollView>
  );
}
const s = StyleSheet.create({
  wrap: { padding: spacing.lg, gap: spacing.md, backgroundColor: colors.bg, flexGrow: 1 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, justifyContent: 'center' },
});
