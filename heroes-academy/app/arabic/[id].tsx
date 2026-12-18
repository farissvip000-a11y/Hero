import { useMemo, useState } from 'react';
import { View, Text, Pressable, StyleSheet, ScrollView } from 'react-native';
import { useLocalSearchParams, router } from 'expo-router';
import { content } from '../../src/content';
import { recordAttempt, addXp } from '../../src/storage/progress';
import { recordAttemptDb } from '../../src/db/db';
import { speakLetter, speakArabic, successFeedback, gentleFeedback } from '../../src/audio/speak';
import Celebration from '../../src/components/Celebration';
import { colors, radii, spacing } from '../../src/theme/colors';
export default function LetterLesson() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const letter = content.arabicLetters.find((l) => l.id === id) ?? content.arabicLetters[0];
  const [picked, setPicked] = useState<string | null>(null);
  const choices = useMemo(() => {
    const others = content.arabicLetters.filter((l) => l.id !== letter.id).slice(0, 3);
    return [letter, ...others].sort((a, b) => a.id.localeCompare(b.id));
  }, [letter]);
  async function choose(choiceId: string) {
    if (picked) return; setPicked(choiceId);
    const correct = choiceId === letter.id;
    await recordAttempt(letter.id, correct); await recordAttemptDb('child', letter.id, correct);
    if (correct) { await addXp(10); successFeedback(); } else gentleFeedback();
  }
  const correct = picked === letter.id;
  return (
    <ScrollView contentContainerStyle={s.wrap}>
      <Text style={s.big}>{letter.letter}</Text>
      <Text style={s.word}>{letter.emoji} {letter.word}</Text>
      <Pressable style={s.speak} onPress={() => speakLetter(letter.name, letter.word)}><Text style={s.speakText}>🔊 اسمع الحرف</Text></Pressable>
      <Text style={s.h}>أشكال الحرف</Text>
      <View style={s.row}>
        {([['منفصل', letter.forms.isolated], ['أول الكلمة', letter.forms.initial], ['وسط الكلمة', letter.forms.medial], ['آخر الكلمة', letter.forms.final]] as const).map(([label, form]) => (
          <View key={label} style={s.formCard}><Text style={s.formText}>{form}</Text><Text style={s.formLabel}>{label}</Text></View>))}
      </View>
      <Text style={s.h}>الحركات</Text>
      <View style={s.row}>{Object.values(letter.harakat).map((h) => (
        <Pressable key={h} style={s.formCard} onPress={() => speakArabic(h)}><Text style={s.formText}>{h}</Text></Pressable>))}
      </View>
      <Text style={s.q}>اختر حرف «{letter.name}»:</Text>
      <View style={s.row}>{choices.map((c) => (
        <Pressable key={c.id} onPress={() => choose(c.id)} style={[s.choice, picked === c.id && (c.id === letter.id ? s.good : s.bad)]}><Text style={s.choiceText}>{c.letter}</Text></Pressable>))}
      </View>
      <Celebration show={correct} />
      {picked && <Text style={s.feedback}>{correct ? '🎉 أحسنت يا بطل! +10 نقاط' : '💪 محاولة جميلة! جرّب مرة أخرى'}</Text>}
      <Pressable style={s.writeBtn} onPress={() => router.push(`/arabic/write?id=${letter.id}` as never)}><Text style={s.speakText}>✍️ تدرّب على الكتابة</Text></Pressable>
      <Pressable onPress={() => router.back()}><Text style={s.back}>رجوع</Text></Pressable>
    </ScrollView>
  );
}
const s = StyleSheet.create({
  wrap: { backgroundColor: colors.bg, alignItems: 'center', padding: spacing.lg, gap: spacing.md },
  big: { fontSize: 110, fontWeight: '900', color: colors.violet },
  word: { fontSize: 30, fontWeight: '700', color: colors.text },
  speak: { backgroundColor: colors.sky, borderRadius: radii.button, paddingVertical: 12, paddingHorizontal: 28 },
  speakText: { color: '#fff', fontSize: 18, fontWeight: '700' },
  h: { fontSize: 19, fontWeight: '800', color: colors.text, marginTop: spacing.sm },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, justifyContent: 'center' },
  formCard: { backgroundColor: colors.card, borderRadius: radii.card, paddingVertical: 10, paddingHorizontal: 16, alignItems: 'center' },
  formText: { fontSize: 26, fontWeight: '800', color: colors.text },
  formLabel: { fontSize: 12, color: colors.muted },
  q: { fontSize: 19, color: colors.text, marginTop: spacing.md },
  choice: { backgroundColor: colors.card, borderRadius: radii.card, paddingVertical: 16, paddingHorizontal: 22 },
  good: { backgroundColor: '#BBF7D0' }, bad: { backgroundColor: '#FDE68A' },
  choiceText: { fontSize: 30, fontWeight: '800', color: colors.text },
  feedback: { fontSize: 19, fontWeight: '700', color: colors.text },
  writeBtn: { backgroundColor: colors.green, borderRadius: radii.button, paddingVertical: 12, paddingHorizontal: 28 },
  back: { fontSize: 16, color: colors.muted },
});
