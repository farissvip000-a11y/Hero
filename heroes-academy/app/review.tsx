import { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import { router } from 'expo-router';
import { colors, spacing } from '../src/theme/colors';
import { ScreenHeader, ChoiceButton, PrimaryButton, Card, BidiText, ConfirmExit } from '../src/components/ui';
import { useTextScale, useSpeak } from '../src/components/hooks';
import { getDueReviews, getWeakSkills, recordAttempt, recordActivityType, recordIndependentTest, computeReward, grantReward } from '../src/components/engineAdapter';
import { skillTitle } from '../src/components/contentAdapter';
import type { BankQuestion } from '../src/components/questionBank';
import Hero from '../src/components/Hero';
import Celebration from '../src/components/Celebration';

const PER_SKILL = 2;
export default function Review() {
  const scale = useTextScale();
  const speak = useSpeak();
  const [items, setItems] = useState<BankQuestion[]>([]);
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [perSkill, setPerSkill] = useState<Record<string, { correct: number; total: number }>>({});
  const [confirmExit, setConfirmExit] = useState(false);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    void recordActivityType('review');
    (async () => {
      const due = await getDueReviews();
      const weak = await getWeakSkills();
      const pool = [...new Set([...due, ...weak])].slice(0, 4);
      const usePool = pool.length ? pool : ['ar-letter-names', 'math-add-concrete'];
      const bankMod = await import('../src/components/questionBank'); await bankMod.initQuestionBank(); const { buildQuestionForSkill } = bankMod;
      const qs: BankQuestion[] = [];
      usePool.forEach((skillId, si) => {
        for (let k = 0; k < PER_SKILL; k++) qs.push(buildQuestionForSkill(skillId, 50 + si * 13 + k * 7, 1));
      });
      setItems(qs);
      setLoaded(true);
    })();
  }, []);
  const item = items[i];
  async function answer(v: string) {
    if (!item || picked) return;
    const correct = v === item.answer;
    setPicked(v);
    await recordAttempt(item.skillId, correct, { independent: true, hintLevel: 0 });
    const next = { ...perSkill, [item.skillId]: { correct: (perSkill[item.skillId]?.correct ?? 0) + (correct ? 1 : 0), total: (perSkill[item.skillId]?.total ?? 0) + 1 } };
    setPerSkill(next);
    setStreak(correct ? streak + 1 : 0);
    if (correct) { setScore(score + 1); const r = computeReward({ base: 8, independent: true, hintLevel: 0, retentionPass: true }); await grantReward(r); speak.successFeedback(); }
    else speak.gentleFeedback();
    if (next[item.skillId].total >= PER_SKILL) {
      await recordIndependentTest(item.skillId, next[item.skillId].correct, next[item.skillId].total);
    }
  }
  if (!loaded) return (<View style={s.wrap}><ScreenHeader title="🧠 مراجعة ذكية" /><Text style={{ fontSize: 16 * scale, color: colors.muted }}>نجهّز مراجعتك…</Text></View>);
  if (!item) return (
    <ScrollView contentContainerStyle={s.wrap}>
      <ScreenHeader title="🧠 مراجعة ذكية" />
      <Hero mood="celebrate" size={90} />
      <Text style={{ fontSize: 22 * scale, fontWeight: '800', color: colors.text, textAlign: 'center' }}>أنهيت مراجعة اليوم 🎉</Text>
      <Text style={{ fontSize: 16 * scale, color: colors.muted, textAlign: 'center' }}>نتيجتك: {score} من {items.length} — المراجعة المتباعدة تثبّت مهاراتك في الذاكرة</Text>
      {Object.entries(perSkill).map(([id, r]) => (
        <Text key={id} style={{ fontSize: 15 * scale, color: colors.text }}>{skillTitle(id)}: {r.correct}/{r.total} {r.correct / r.total >= 0.8 ? '⭐ ثابتة' : '🔁 سنراجعها قريبًا'}</Text>
      ))}
      <PrimaryButton label="عودة للرئيسية" onPress={() => router.replace('/home')} />
    </ScrollView>
  );
  return (
    <ScrollView contentContainerStyle={s.wrap}>
      <ScreenHeader title="🧠 مراجعة ذكية" instructionAr="أجب بنفسك دون مساعدة" onBack={() => setConfirmExit(true)} />
      <Card>
        <Text style={{ fontSize: 14 * scale, color: colors.muted }}>السؤال {i + 1} من {items.length} — مهارة: {skillTitle(item.skillId)}</Text>
        {item.visual ? <Text style={{ fontSize: 22 * scale, textAlign: 'center' }}>{item.visual}</Text> : null}
        <BidiText style={{ fontSize: 22 * scale, fontWeight: '800', color: colors.text, textAlign: 'center' }}>{item.promptAr}</BidiText>
        <PrimaryButton label="🔊 اسمع السؤال" color={colors.sky} onPress={() => (item.audioEnglish ? speak.speakEnglish(item.audioText ?? item.promptAr) : speak.speakArabic(item.audioText ?? item.promptAr))} />
        <View style={s.row}>{item.options.map((o) => (
          <ChoiceButton key={o} label={o} big state={picked === o ? (o === item.answer ? 'correct' : 'wrong') : picked && o === item.answer ? 'correct' : 'idle'} onPress={() => answer(o)} />))}
        </View>
        {picked && (
          <>
            <Celebration show={picked === item.answer} streak={streak} />
            <Text style={{ fontSize: 16 * scale, fontWeight: '800', color: colors.text, textAlign: 'center' }}>{picked === item.answer ? '🎉 صحيح! المهارة تثبت' : '💪 سنراجعها معًا مرة أخرى قريبًا'}</Text>
            <PrimaryButton label="التالي" color={colors.green} onPress={() => { setI(i + 1); setPicked(null); }} />
          </>
        )}
      </Card>
      <ConfirmExit visible={confirmExit} onStay={() => setConfirmExit(false)} onExit={() => { setConfirmExit(false); router.back(); }} />
    </ScrollView>
  );
}
const s = StyleSheet.create({
  wrap: { padding: spacing.lg, gap: spacing.md, backgroundColor: colors.bg, flexGrow: 1, alignItems: 'center' },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, justifyContent: 'center' },
});
