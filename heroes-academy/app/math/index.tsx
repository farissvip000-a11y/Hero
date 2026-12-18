import { useMemo, useState } from 'react';
import { View, Text, Pressable, StyleSheet, ScrollView } from 'react-native';
import { content } from '../../src/content';
import { recordAttempt, addXp } from '../../src/storage/progress';
import { recordAttemptDb } from '../../src/db/db';
import { colors, radii, spacing } from '../../src/theme/colors';
const SKILLS = [
  { id: 'all', title: 'الكل' }, { id: 'numbers-0-20', title: 'الأرقام' }, { id: 'addition', title: 'الجمع' },
  { id: 'subtraction', title: 'الطرح' }, { id: 'multiplication', title: 'الضرب' }, { id: 'division', title: 'القسمة' },
  { id: 'fractions', title: 'الكسور' }, { id: 'place-value', title: 'القيمة المكانية' }, { id: 'life-math', title: 'مسائل حياتية' },
] as const;
export default function MathWorld() {
  const [skill, setSkill] = useState<string>('all'); const [i, setI] = useState(0); const [picked, setPicked] = useState<number | null>(null); const [score, setScore] = useState(0);
  const list = useMemo(() => skill === 'all' ? content.mathExercises : content.mathExercises.filter((m) => m.skill === skill), [skill]);
  const ex = list[i % list.length];
  async function answer(v: number) {
    if (picked !== null) return; setPicked(v);
    const ok = v === ex.answer;
    await recordAttempt(ex.skill, ok); await recordAttemptDb('child', ex.skill, ok);
    if (ok) { setScore(score + 1); await addXp(10); }
  }
  return (
    <ScrollView contentContainerStyle={s.wrap}>
      <Text style={s.title}>🔢 مدينة الأرقام</Text>
      <Text style={s.sub}>نقاطك في هذه الجلسة: {score}</Text>
      <View style={s.row}>{SKILLS.map((sk) => (
        <Pressable key={sk.id} onPress={() => { setSkill(sk.id); setI(0); setPicked(null); }} style={[s.chip, skill === sk.id && s.chipOn]}><Text style={s.chipText}>{sk.title}</Text></Pressable>))}
      </View>
      {ex.visual ? <Text style={s.visual}>{ex.visual}</Text> : null}
      <Text style={s.q}>{ex.prompt}</Text>
      <View style={s.row}>{ex.options.map((o) => (
        <Pressable key={o} onPress={() => answer(o)} style={[s.choice, picked === o && (o === ex.answer ? s.good : s.bad)]}><Text style={s.choiceText}>{o}</Text></Pressable>))}
      </View>
      {picked !== null && <Text style={s.fb}>{picked === ex.answer ? '🎉 صحيح يا بطل!' : '💪 قرّبت! جرّب تاني'}</Text>}
      <Pressable style={s.next} onPress={() => { setI(i + 1); setPicked(null); }}><Text style={s.nextText}>التالي ⬅️</Text></Pressable>
    </ScrollView>
  );
}
const s = StyleSheet.create({
  wrap: { padding: spacing.lg, gap: spacing.md, backgroundColor: colors.bg, alignItems: 'center' },
  title: { fontSize: 26, fontWeight: '800', color: colors.text },
  sub: { color: colors.muted, fontSize: 15 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, justifyContent: 'center' },
  chip: { backgroundColor: colors.card, borderRadius: radii.chip, paddingVertical: 8, paddingHorizontal: 14 },
  chipOn: { backgroundColor: colors.gold },
  chipText: { fontSize: 14, fontWeight: '700', color: colors.text },
  visual: { fontSize: 22, textAlign: 'center' },
  q: { fontSize: 29, fontWeight: '700', color: colors.text },
  choice: { backgroundColor: colors.card, borderRadius: radii.card, paddingVertical: 14, paddingHorizontal: 24 },
  good: { backgroundColor: '#BBF7D0' }, bad: { backgroundColor: '#FDE68A' },
  choiceText: { fontSize: 26, fontWeight: '800', color: colors.text },
  fb: { fontSize: 19, fontWeight: '700', color: colors.text },
  next: { backgroundColor: colors.green, borderRadius: radii.button, paddingVertical: 12, paddingHorizontal: 30 },
  nextText: { color: '#fff', fontSize: 18, fontWeight: '700' },
});
