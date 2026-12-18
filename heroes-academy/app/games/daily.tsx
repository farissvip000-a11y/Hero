import { useMemo, useState } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { content } from '../../src/content';
import { recordAttempt, addXp } from '../../src/storage/progress';
import { colors, radii, spacing } from '../../src/theme/colors';
export default function Daily() {
  const daySeed = new Date().getDate();
  const questions = useMemo(() => {
    const L = content.arabicLetters[daySeed % 28]; const M = content.mathExercises[daySeed % content.mathExercises.length]; const E = content.englishLetters[daySeed % 26];
    return [
      { skill: L.id, prompt: `اختر حرف ${L.name}`, options: [L.letter, ...content.arabicLetters.filter((x) => x.id !== L.id).slice(0, 3).map((x) => x.letter)], answer: L.letter },
      { skill: M.skill, prompt: M.prompt, options: M.options.map(String), answer: String(M.answer) },
      { skill: E.id, prompt: `Which word starts with ${E.upper}?`, options: [E.word, ...content.englishLetters.filter((x) => x.id !== E.id).slice(0, 3).map((x) => x.word)], answer: E.word },
    ];
  }, [daySeed]);
  const [i, setI] = useState(0); const [picked, setPicked] = useState<string | null>(null); const [score, setScore] = useState(0);
  const q = questions[i];
  async function answer(v: string) {
    if (!q || picked) return; setPicked(v);
    const ok = v === q.answer; await recordAttempt(q.skill, ok);
    if (ok) setScore(score + 1);
    if (i === questions.length - 1 && ok) await addXp(15);
  }
  if (!q) return (<View style={s.wrap}><Text style={s.title}>📅 أنهيت تحدي اليوم!</Text><Text style={s.q}>نتيجتك: {score} من {questions.length} 🎉</Text></View>);
  return (
    <View style={s.wrap}>
      <Text style={s.title}>📅 التحدي اليومي</Text>
      <Text style={s.q}>{q.prompt}</Text>
      <View style={s.row}>{q.options.map((o) => (
        <Pressable key={o} onPress={() => answer(o)} style={[s.choice, picked === o && (o === q.answer ? s.good : s.bad)]}><Text style={s.choiceText}>{o}</Text></Pressable>))}
      </View>
      {picked && <Pressable style={s.next} onPress={() => { setI(i + 1); setPicked(null); }}><Text style={s.nextText}>التالي</Text></Pressable>}
    </View>
  );
}
const s = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: colors.bg, padding: spacing.lg, gap: spacing.md, alignItems: 'center' },
  title: { fontSize: 27, fontWeight: '800', color: colors.text },
  q: { fontSize: 23, fontWeight: '800', color: colors.text, textAlign: 'center' },
  row: { flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap', justifyContent: 'center' },
  choice: { backgroundColor: colors.card, borderRadius: radii.card, paddingVertical: 14, paddingHorizontal: 20 },
  good: { backgroundColor: '#BBF7D0' }, bad: { backgroundColor: '#FDE68A' },
  choiceText: { fontSize: 22, fontWeight: '800', color: colors.text },
  next: { backgroundColor: colors.violet, borderRadius: radii.button, paddingVertical: 12, paddingHorizontal: 28 },
  nextText: { color: '#fff', fontSize: 17, fontWeight: '700' },
});
