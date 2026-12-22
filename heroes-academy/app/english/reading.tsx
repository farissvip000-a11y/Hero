import { useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import { colors, spacing } from '../../src/theme/colors';
import { ScreenHeader, ChoiceButton, PrimaryButton, Card, BidiText } from '../../src/components/ui';
import { useTextScale, useSpeak } from '../../src/components/hooks';
import { recordAttempt, computeReward, grantReward } from '../../src/components/engineAdapter';
import type { EnReadingText } from '../../src/components/contentHeavy';
import { useHeavyContent } from '../../src/components/useHeavy';
import { FluencyObserver } from '../../src/components/FluencyObserver';
import Celebration from '../../src/components/Celebration';

export default function EnglishReading() {
  const scale = useTextScale();
  const speak = useSpeak();
  const heavy = useHeavyContent();
  const levels = useMemo(() => heavy?.getEnglishReading() ?? [], [heavy]);
  const [level, setLevel] = useState(1);
  const [open, setOpen] = useState<EnReadingText | null>(null);
  const [independent, setIndependent] = useState(false);
  const [qIdx, setQIdx] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [score, setScore] = useState(0);
  const [fluencyOpen, setFluencyOpen] = useState(false);
  const texts = levels.find((l) => l.level === level)?.texts ?? [];
  const question = open?.questions[qIdx];
  async function answer(v: string) {
    if (!open || !question || picked) return;
    const correct = v === question.answer;
    setPicked(v);
    await recordAttempt(level >= 2 ? 'en-reading-stories' : 'en-reading-sentences', correct, { independent, hintLevel: 0 });
    if (correct) { setScore(score + 1); const r = computeReward({ base: 15, independent, hintLevel: 0 }); await grantReward(r); }
  }
  if (open && fluencyOpen) return (
    <ScrollView contentContainerStyle={s.wrap}>
      <ScreenHeader title={`📈 Fluency: ${open.title}`} instructionAr="يقرأ الطفل، وولي الأمر يلاحظ ويسجّل" onBack={() => setFluencyOpen(false)} />
      <FluencyObserver
        language="english" level={(level >= 1 && level <= 3 ? level : 1) as 1 | 2 | 3} textId={open.id} title={open.title}
        words={open.sentences.join(' ').split(/\s+/).filter(Boolean)}
        questions={open.questions} audioText={open.sentences.join(' ')}
        skillId={level >= 2 ? 'en-reading-stories' : 'en-reading-sentences'}
        onClose={() => setFluencyOpen(false)}
      />
    </ScrollView>
  );
  if (open) return (
    <ScrollView contentContainerStyle={s.wrap}>
      <ScreenHeader title={open.title} instructionAr="اقرأ النص ثم أجب عن الأسئلة" onBack={() => { setOpen(null); setQIdx(0); setPicked(null); setScore(0); }} />
      <Card>
        <View style={s.row}>
          <ChoiceButton label="🔊 وضع الاستماع" state={!independent ? 'selected' : 'idle'} onPress={() => setIndependent(false)} />
          <ChoiceButton label="📖 قراءة مستقلة" state={independent ? 'selected' : 'idle'} onPress={() => setIndependent(true)} />
        </View>
        {open.sentences.map((sen) => (
          <View key={sen} style={{ gap: 4 }}>
            <BidiText style={{ fontSize: 20 * scale, color: colors.text }}>{sen}</BidiText>
            {!independent && <PrimaryButton label="🔊 اسمع الجملة" color={colors.sky} onPress={() => speak.speakEnglish(sen)} />}
          </View>
        ))}
        {!independent && <PrimaryButton label="🔊 اسمع النص كاملًا" color={colors.orange} onPress={() => speak.speakEnglish(open.sentences.join(' '))} />}
        <PrimaryButton label="📈 قياس الطلاقة مع ولي الأمر" color={colors.violet} onPress={() => setFluencyOpen(true)} accessibilityHint="مؤقت وتسجيل أخطاء القراءة بملاحظة ولي الأمر" />
      </Card>
      {question ? (
        <Card>
          <Text style={{ fontSize: 14 * scale, color: colors.muted }}>سؤال {qIdx + 1} من {open.questions.length}{independent ? ' — قراءة مستقلة ⭐' : ''}</Text>
          <BidiText style={{ fontSize: 19 * scale, fontWeight: '800', color: colors.text }}>{question.promptAr}</BidiText>
          <View style={s.row}>
            {question.options.map((o) => (
              <ChoiceButton key={o} label={o} state={picked === o ? (o === question.answer ? 'correct' : 'wrong') : picked && o === question.answer ? 'correct' : 'idle'} onPress={() => answer(o)} />
            ))}
          </View>
          {picked && (
            <>
              <Text style={{ fontSize: 16 * scale, fontWeight: '800', color: colors.text, textAlign: 'center' }}>{picked === question.answer ? '🎉 Correct!' : `💪 The answer is: ${question.answer}`}</Text>
              <PrimaryButton label="السؤال التالي" color={colors.green} onPress={() => { setQIdx(qIdx + 1); setPicked(null); }} />
            </>
          )}
        </Card>
      ) : (
        <Card>
          <Celebration show />
          <Text style={{ fontSize: 19 * scale, fontWeight: '800', color: colors.text, textAlign: 'center' }}>أنهيت النص! نتيجتك {score} من {open.questions.length} 🎉</Text>
          <PrimaryButton label="نصوص أخرى" onPress={() => { setOpen(null); setQIdx(0); setScore(0); }} />
        </Card>
      )}
    </ScrollView>
  );
  return (
    <ScrollView contentContainerStyle={s.wrap}>
      <ScreenHeader title="📖 English Reading" instructionAr="اختر نصًا واقرأه وافهمه" />
      <Text style={{ fontSize: 14 * scale, color: colors.muted }}>{levels.reduce((n, l) => n + l.texts.length, 0)} نصًا في ثلاثة مستويات — وفي كل نص قياس طلاقة مع ولي الأمر.</Text>
      <View style={s.row}>
        {levels.map((l) => (
          <ChoiceButton key={l.level} label={`Level ${l.level}`} state={level === l.level ? 'selected' : 'idle'} onPress={() => setLevel(l.level)} />
        ))}
      </View>
      {texts.map((t) => (
        <Card key={t.id}>
          <Text style={{ fontSize: 20 * scale, fontWeight: '800', color: colors.text }}>{t.title}</Text>
          <Text style={{ fontSize: 14 * scale, color: colors.muted }}>{t.sentences.length} جمل — {t.questions.length} أسئلة فهم</Text>
          <PrimaryButton label="اقرأ النص" onPress={() => { setOpen(t); setQIdx(0); setPicked(null); setScore(0); }} />
        </Card>
      ))}
    </ScrollView>
  );
}
const s = StyleSheet.create({
  wrap: { padding: spacing.lg, gap: spacing.md, backgroundColor: colors.bg, flexGrow: 1 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, justifyContent: 'center' },
});
