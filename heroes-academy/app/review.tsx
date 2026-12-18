import { useEffect, useMemo, useState } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { content } from '../src/content';
import { getWeakSkills, getDueReviews, recordAttempt, addXp } from '../src/storage/progress';
import { speakArabic } from '../src/audio/speak';
import Hero from '../src/components/Hero';
import { colors, radii, spacing } from '../src/theme/colors';
interface Item { skill: string; prompt: string; options: string[]; answer: string; }
function buildItems(weak: string[]): Item[] {
  const items: Item[] = [];
  for (const id of weak) {
    const letter = content.arabicLetters.find((l) => l.id === id);
    if (letter) { const others = content.arabicLetters.filter((l) => l.id !== id).slice(0, 3); items.push({ skill: id, prompt: `اختر حرف ${letter.name}`, options: [letter.letter, ...others.map((o) => o.letter)], answer: letter.letter }); continue; }
    const ex = content.mathExercises.find((m) => m.skill === id);
    if (ex) items.push({ skill: id, prompt: ex.prompt, options: ex.options.map(String), answer: String(ex.answer) });
  }
  if (!items.length) content.mathExercises.slice(0, 5).forEach((m) => items.push({ skill: m.skill, prompt: m.prompt, options: m.options.map(String), answer: String(m.answer) }));
  return items.slice(0, 8);
}
export default function Review() {
  const [items, setItems] = useState<Item[]>([]); const [i, setI] = useState(0); const [picked, setPicked] = useState<string | null>(null); const [score, setScore] = useState(0);
  useEffect(() => { (async () => { const weak = [...(await getWeakSkills()), ...(await getDueReviews())]; setItems(buildItems([...new Set(weak)])); })(); }, []);
  const item = items[i];
  async function answer(v: string) {
    if (!item || picked) return;
    const correct = v === item.answer; setPicked(v);
    await recordAttempt(item.skill, correct);
    if (correct) { setScore(score + 1); await addXp(5); }
  }
  if (!item) return (<View style={s.wrap}><Hero mood="celebrate" size={90} /><Text style={s.title}>أنهيت مراجعة اليوم 🎉</Text><Text style={s.sub}>نتيجتك: {score} من {items.length || 0}</Text></View>);
  return (
    <View style={s.wrap}>
      <Text style={s.title}>🧠 مراجعة ذكية</Text>
      <Text style={s.sub}>السؤال {i + 1} من {items.length}</Text>
      <Text style={s.q}>{item.prompt}</Text>
      <Pressable onPress={() => speakArabic(item.prompt)}><Text style={s.listen}>🔊 اسمع السؤال</Text></Pressable>
      <View style={s.row}>{item.options.map((o) => (
        <Pressable key={o} onPress={() => answer(o)} style={[s.choice, picked === o && (o === item.answer ? s.good : s.bad)]}><Text style={s.choiceText}>{o}</Text></Pressable>))}
      </View>
      {picked && <><Text style={s.fb}>{picked === item.answer ? '🎉 صحيح!' : '💪 سنراجعها معًا مرة أخرى'}</Text>
      <Pressable style={s.next} onPress={() => { setI(i + 1); setPicked(null); }}><Text style={s.nextText}>التالي</Text></Pressable></>}
    </View>
  );
}
const s = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: colors.bg, padding: spacing.lg, gap: spacing.md, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 26, fontWeight: '800', color: colors.text },
  sub: { color: colors.muted, fontSize: 15 },
  q: { fontSize: 25, fontWeight: '800', color: colors.text, textAlign: 'center' },
  listen: { color: colors.sky, fontWeight: '700', fontSize: 16 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, justifyContent: 'center' },
  choice: { backgroundColor: colors.card, borderRadius: radii.card, paddingVertical: 14, paddingHorizontal: 22 },
  good: { backgroundColor: '#BBF7D0' }, bad: { backgroundColor: '#FDE68A' },
  choiceText: { fontSize: 24, fontWeight: '800', color: colors.text },
  fb: { fontSize: 18, fontWeight: '700', color: colors.text },
  next: { backgroundColor: colors.violet, borderRadius: radii.button, paddingVertical: 12, paddingHorizontal: 30 },
  nextText: { color: '#fff', fontSize: 17, fontWeight: '700' },
});
