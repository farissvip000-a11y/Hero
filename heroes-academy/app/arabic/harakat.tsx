import { useState } from 'react';
import { View, Text, Pressable, StyleSheet, ScrollView } from 'react-native';
import { content } from '../../src/content';
import { recordAttempt, addXp } from '../../src/storage/progress';
import { speakArabic } from '../../src/audio/speak';
import { colors, radii, spacing } from '../../src/theme/colors';
export default function Harakat() {
  const [open, setOpen] = useState<string | null>(null); const [picked, setPicked] = useState<string | null>(null);
  const lesson = content.harakat.find((h) => h.id === open);
  async function answer(v: string) {
    if (!lesson || picked) return; setPicked(v);
    const ex = lesson.exercises[0]; const correct = v === ex.answer;
    await recordAttempt(lesson.id, correct); if (correct) await addXp(10);
  }
  if (lesson) return (
    <ScrollView contentContainerStyle={s.wrap}>
      <Text style={s.title}>{lesson.title} {lesson.symbol}</Text>
      <Text style={s.sub}>{lesson.explanation}</Text>
      <View style={s.row}>{lesson.examples.map((e) => (
        <Pressable key={e} style={s.ex} onPress={() => speakArabic(e)}><Text style={s.exText}>{e} 🔊</Text></Pressable>))}
      </View>
      <Text style={s.q}>{lesson.exercises[0].prompt}</Text>
      <View style={s.row}>{lesson.exercises[0].options.map((o) => (
        <Pressable key={o} onPress={() => answer(o)} style={[s.ex, picked === o && (o === lesson.exercises[0].answer ? s.good : s.bad)]}><Text style={s.exText}>{o}</Text></Pressable>))}
      </View>
      {picked && <Text style={s.fb}>{picked === lesson.exercises[0].answer ? '🎉 صحيح!' : '💪 جرّب مرة أخرى'}</Text>}
      <Pressable onPress={() => { setOpen(null); setPicked(null); }}><Text style={s.back}>كل الحركات</Text></Pressable>
    </ScrollView>);
  return (
    <ScrollView contentContainerStyle={s.wrap}>
      <Text style={s.title}>✨ الحركات والمد والتنوين</Text>
      {content.harakat.map((h) => (
        <Pressable key={h.id} style={s.card} onPress={() => setOpen(h.id)}><Text style={s.line}>{h.title} — {h.symbol}</Text></Pressable>))}
    </ScrollView>);
}
const s = StyleSheet.create({
  wrap: { padding: spacing.lg, gap: spacing.md, backgroundColor: colors.bg },
  title: { fontSize: 27, fontWeight: '800', color: colors.text },
  sub: { fontSize: 17, color: colors.muted },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  ex: { backgroundColor: colors.card, borderRadius: radii.card, paddingVertical: 12, paddingHorizontal: 18 },
  exText: { fontSize: 24, fontWeight: '700', color: colors.text },
  good: { backgroundColor: '#BBF7D0' }, bad: { backgroundColor: '#FDE68A' },
  q: { fontSize: 20, fontWeight: '800', color: colors.text },
  fb: { fontSize: 18, fontWeight: '700', color: colors.text },
  back: { color: colors.muted, textAlign: 'center', fontSize: 16 },
  card: { backgroundColor: colors.card, borderRadius: radii.card, padding: spacing.md },
  line: { fontSize: 18, color: colors.text },
});
