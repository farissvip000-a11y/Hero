import { useMemo, useState } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { router } from 'expo-router';
import { content } from '../src/content';
import { saveAssessment, addXp } from '../src/storage/progress';
import { speakArabic } from '../src/audio/speak';
import Hero from '../src/components/Hero';
import { colors, radii, spacing } from '../src/theme/colors';

interface Q { subject: 'arabic' | 'math' | 'english'; skill: string; prompt: string; options: string[]; answer: string; }
function buildQuestions(): Q[] {
  const qs: Q[] = [];
  const letters = content.arabicLetters;
  [0, 5, 12, 20].forEach((i, n) => {
    const L = letters[i]; const others = letters.filter((x) => x.id !== L.id).slice(n, n + 3);
    qs.push({ subject: 'arabic', skill: 'arabic-letters', prompt: `اختر حرف ${L.name}`, options: [L.letter, ...others.map((o) => o.letter)], answer: L.letter });
  });
  content.mathExercises.slice(0, 4).forEach((m) => qs.push({ subject: 'math', skill: m.skill, prompt: m.prompt, options: m.options.map(String), answer: String(m.answer) }));
  content.englishLetters.slice(0, 3).forEach((e, n) => {
    const others = content.englishLetters.filter((x) => x.id !== e.id).slice(n, n + 3);
    qs.push({ subject: 'english', skill: 'english-letters', prompt: `Which letter is ${e.upper}?`, options: [e.upper, ...others.map((o) => o.upper)], answer: e.upper });
  });
  return qs;
}
export default function Assessment() {
  const questions = useMemo(buildQuestions, []);
  const [i, setI] = useState(0); const [score, setScore] = useState<Record<string, number>>({}); const [done, setDone] = useState(false);
  async function answer(q: Q, value: string) {
    const correct = value === q.answer;
    const next = { ...score, [q.subject]: (score[q.subject] ?? 0) + (correct ? 1 : 0) };
    setScore(next);
    if (i + 1 >= questions.length) {
      await saveAssessment('arabic', (next.arabic ?? 0) >= 3 ? 'harakat' : 'arabic-letters');
      await saveAssessment('math', (next.math ?? 0) >= 3 ? 'addition' : 'numbers-0-20');
      await saveAssessment('english', (next.english ?? 0) >= 2 ? 'english-words' : 'english-letters');
      await addXp(20); setDone(true);
    } else setI(i + 1);
  }
  if (done) return (
    <View style={s.wrap}><Hero mood="celebrate" size={90} />
      <Text style={s.title}>أحسنت! عرفنا مستواك 🎉</Text>
      <Text style={s.sub}>سنبدأ من أول مهارة تحتاج تقوية، خطوة خطوة.</Text>
      <Pressable style={s.primary} onPress={() => router.replace('/home')}><Text style={s.btn}>ابدأ المغامرة</Text></Pressable>
    </View>);
  const q = questions[i];
  return (
    <View style={s.wrap}>
      <Text style={s.progress}>السؤال {i + 1} من {questions.length}</Text>
      <Text style={s.q}>{q.prompt}</Text>
      <Pressable onPress={() => speakArabic(q.prompt)}><Text style={s.listen}>🔊 اسمع السؤال</Text></Pressable>
      <View style={s.row}>{q.options.map((o) => (
        <Pressable key={o} style={s.choice} onPress={() => answer(q, o)}><Text style={s.choiceText}>{o}</Text></Pressable>))}
      </View>
    </View>
  );
}
const s = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: colors.bg, padding: spacing.lg, gap: spacing.md, justifyContent: 'center', alignItems: 'center' },
  progress: { color: colors.muted, fontSize: 15 },
  q: { fontSize: 26, fontWeight: '800', color: colors.text, textAlign: 'center' },
  listen: { fontSize: 16, color: colors.sky, fontWeight: '700' },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, justifyContent: 'center' },
  choice: { backgroundColor: colors.card, borderRadius: radii.card, paddingVertical: 16, paddingHorizontal: 24 },
  choiceText: { fontSize: 26, fontWeight: '800', color: colors.text },
  title: { fontSize: 28, fontWeight: '800', color: colors.text, textAlign: 'center' },
  sub: { fontSize: 17, color: colors.muted, textAlign: 'center' },
  primary: { backgroundColor: colors.violet, borderRadius: radii.button, paddingVertical: 16, paddingHorizontal: 40 },
  btn: { color: '#fff', fontSize: 19, fontWeight: '700' },
});
