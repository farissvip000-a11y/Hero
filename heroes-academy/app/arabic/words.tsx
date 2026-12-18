import { useMemo, useState } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { content } from '../../src/content';
import { recordAttempt, addXp } from '../../src/storage/progress';
import { speakArabic } from '../../src/audio/speak';
import { colors, radii, spacing } from '../../src/theme/colors';
export default function Words() {
  const [level, setLevel] = useState(1); const [i, setI] = useState(0); const [built, setBuilt] = useState<string[]>([]); const [done, setDone] = useState(false);
  const words = useMemo(() => content.arabicWords.filter((w) => w.level === level), [level]);
  const word = words[i % words.length];
  const shuffled = useMemo(() => [...word.letters].sort((a, b) => (a.charCodeAt(0) % 5) - (b.charCodeAt(0) % 5)), [word]);
  async function tap(ch: string, idx: number) {
    const next = [...built, ch]; setBuilt(next);
    if (next.length === word.letters.length) {
      const correct = next.join('') === word.word; setDone(true);
      await recordAttempt('arabic-words', correct); if (correct) await addXp(10);
    }
  }
  return (
    <View style={s.wrap}>
      <Text style={s.title}>🧩 كلماتي ({words.length} كلمة)</Text>
      <View style={s.row}>{[1, 2, 3, 4].map((l) => (
        <Pressable key={l} onPress={() => { setLevel(l); setI(0); setBuilt([]); setDone(false); }} style={[s.chip, level === l && s.chipOn]}><Text style={s.chipText}>مستوى {l}</Text></Pressable>))}
      </View>
      <Text style={s.emoji}>{word.emoji}</Text>
      <Pressable onPress={() => speakArabic(word.word)}><Text style={s.listen}>🔊 اسمع الكلمة</Text></Pressable>
      <Text style={s.built}>{built.join('') || '…'}</Text>
      <View style={s.row}>{shuffled.map((ch, idx) => (
        <Pressable key={`${ch}-${idx}`} style={s.choice} onPress={() => tap(ch, idx)}><Text style={s.choiceText}>{ch}</Text></Pressable>))}
      </View>
      {done && <Text style={s.fb}>{built.join('') === word.word ? '🎉 كوّنت الكلمة!' : `💪 الكلمة هي: ${word.word}`}</Text>}
      <Pressable style={s.next} onPress={() => { setI(i + 1); setBuilt([]); setDone(false); }}><Text style={s.nextText}>كلمة جديدة</Text></Pressable>
    </View>
  );
}
const s = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: colors.bg, padding: spacing.lg, gap: spacing.md, alignItems: 'center' },
  title: { fontSize: 25, fontWeight: '800', color: colors.text },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, justifyContent: 'center' },
  chip: { backgroundColor: colors.card, borderRadius: radii.chip, paddingVertical: 8, paddingHorizontal: 16 },
  chipOn: { backgroundColor: colors.gold },
  chipText: { fontSize: 15, fontWeight: '700', color: colors.text },
  emoji: { fontSize: 72 },
  listen: { color: colors.sky, fontWeight: '700', fontSize: 17 },
  built: { fontSize: 34, fontWeight: '800', color: colors.violet },
  choice: { backgroundColor: colors.card, borderRadius: radii.card, paddingVertical: 14, paddingHorizontal: 20 },
  choiceText: { fontSize: 28, fontWeight: '800', color: colors.text },
  fb: { fontSize: 18, fontWeight: '700', color: colors.text },
  next: { backgroundColor: colors.green, borderRadius: radii.button, paddingVertical: 12, paddingHorizontal: 28 },
  nextText: { color: '#fff', fontSize: 17, fontWeight: '700' },
});
