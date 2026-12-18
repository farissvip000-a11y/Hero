import { useMemo, useState } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import * as Speech from 'expo-speech';
import letters from '../../src/content/arabic-letters.json';
import { colors, radii, spacing } from '../../src/theme/colors';
export default function LetterHunter() {
  const [round, setRound] = useState(0); const [score, setScore] = useState(0); const [picked, setPicked] = useState<string | null>(null);
  const target = letters[round % letters.length];
  const choices = useMemo(() => [target, ...letters.filter((l) => l.id !== target.id).slice(round % 5, (round % 5) + 3)], [round, target]);
  return (
    <View style={s.wrap}>
      <Text style={s.title}>🎯 صائد الحروف</Text>
      <Text style={s.score}>النقاط: {score}</Text>
      <Pressable style={s.speak} onPress={() => Speech.speak(target.name, { language: 'ar' })}><Text style={s.speakText}>🔊 اسمع واصطد الحرف</Text></Pressable>
      <View style={s.row}>{choices.map((c) => (
        <Pressable key={c.id} style={[s.choice, picked === c.id && (c.id === target.id ? s.good : s.bad)]}
          onPress={() => { setPicked(c.id); if (c.id === target.id) setScore(score + 10); }}>
          <Text style={s.choiceText}>{c.letter}</Text></Pressable>))}
      </View>
      {picked && <Text style={s.fb}>{picked === target.id ? '🎉 اصطدته يا بطل!' : '💪 الحرف الصحيح قريب، ركّز'}</Text>}
      <Pressable style={s.next} onPress={() => { setRound(round + 1); setPicked(null); }}><Text style={s.nextText}>جولة جديدة</Text></Pressable>
    </View>
  );
}
const s = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: colors.bg, alignItems: 'center', padding: spacing.lg, gap: spacing.md },
  title: { fontSize: 28, fontWeight: '800', color: colors.text },
  score: { fontSize: 18, color: colors.muted },
  speak: { backgroundColor: colors.orange, borderRadius: radii.button, paddingVertical: 12, paddingHorizontal: 26 },
  speakText: { color: '#fff', fontSize: 18, fontWeight: '700' },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, justifyContent: 'center' },
  choice: { backgroundColor: colors.card, borderRadius: radii.card, paddingVertical: 18, paddingHorizontal: 24 },
  good: { backgroundColor: '#BBF7D0' }, bad: { backgroundColor: '#FDE68A' },
  choiceText: { fontSize: 32, fontWeight: '800', color: colors.text },
  fb: { fontSize: 19, fontWeight: '700', color: colors.text },
  next: { backgroundColor: colors.violet, borderRadius: radii.button, paddingVertical: 12, paddingHorizontal: 30 },
  nextText: { color: '#fff', fontSize: 18, fontWeight: '700' },
});
