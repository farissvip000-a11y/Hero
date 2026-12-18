import { useState } from 'react';
import { View, Text, Pressable, StyleSheet, ScrollView } from 'react-native';
import { content } from '../src/content';
import { recordAttempt, addXp } from '../src/storage/progress';
import { speakArabic } from '../src/audio/speak';
import { colors, radii, spacing } from '../src/theme/colors';
export default function Stories() {
  const [open, setOpen] = useState<string | null>(null); const [picked, setPicked] = useState<string | null>(null);
  const story = content.stories.find((x) => x.id === open);
  async function answer(v: string) {
    if (!story || picked) return; setPicked(v);
    const correct = v === story.answer;
    await recordAttempt('reading', correct); if (correct) await addXp(15);
  }
  if (story) return (
    <ScrollView contentContainerStyle={s.wrap}>
      <Text style={s.title}>{story.emoji} {story.title}</Text>
      {story.sentences.map((sen) => <Text key={sen} style={s.sentence}>{sen}</Text>)}
      <Pressable style={s.speak} onPress={() => speakArabic(story.sentences.join(' '))}><Text style={s.speakText}>🔊 اسمع القصة</Text></Pressable>
      <Text style={s.q}>{story.question}</Text>
      {story.options.map((o) => (
        <Pressable key={o} onPress={() => answer(o)} style={[s.choice, picked === o && (o === story.answer ? s.good : s.bad)]}><Text style={s.choiceText}>{o}</Text></Pressable>))}
      {picked && <Text style={s.fb}>{picked === story.answer ? '🎉 فهمت القصة يا بطل!' : '💪 اقرأ القصة مرة أخرى'}</Text>}
      <Pressable onPress={() => { setOpen(null); setPicked(null); }}><Text style={s.back}>كل القصص</Text></Pressable>
    </ScrollView>);
  return (
    <ScrollView contentContainerStyle={s.wrap}>
      <Text style={s.title}>📖 قصص القراءة</Text>
      {content.stories.map((st) => (
        <Pressable key={st.id} style={s.card} onPress={() => setOpen(st.id)}><Text style={s.line}>{st.emoji} {st.title}</Text></Pressable>))}
    </ScrollView>);
}
const s = StyleSheet.create({
  wrap: { padding: spacing.lg, gap: spacing.md, backgroundColor: colors.bg },
  title: { fontSize: 27, fontWeight: '800', color: colors.text },
  sentence: { fontSize: 21, color: colors.text, lineHeight: 32 },
  speak: { backgroundColor: colors.sky, borderRadius: radii.button, paddingVertical: 12, alignItems: 'center' },
  speakText: { color: '#fff', fontSize: 17, fontWeight: '700' },
  q: { fontSize: 20, fontWeight: '800', color: colors.text },
  choice: { backgroundColor: colors.card, borderRadius: radii.card, padding: spacing.md },
  good: { backgroundColor: '#BBF7D0' }, bad: { backgroundColor: '#FDE68A' },
  choiceText: { fontSize: 18, color: colors.text },
  fb: { fontSize: 18, fontWeight: '700', color: colors.text },
  back: { color: colors.muted, fontSize: 16, textAlign: 'center' },
  card: { backgroundColor: colors.card, borderRadius: radii.card, padding: spacing.md },
  line: { fontSize: 18, color: colors.text },
});
