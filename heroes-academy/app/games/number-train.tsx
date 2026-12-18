import { useMemo, useState } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { recordAttempt, addXp } from '../../src/storage/progress';
import { colors, radii, spacing } from '../../src/theme/colors';
export default function NumberTrain() {
  const [round, setRound] = useState(0); const [picked, setPicked] = useState<number[]>([]); const [done, setDone] = useState(false);
  const start = (round * 3) % 15;
  const target = useMemo(() => [start + 1, start + 2, start + 3, start + 4, start + 5], [start]);
  const shuffled = useMemo(() => [...target].sort((a, b) => ((a * 7) % 5) - ((b * 7) % 5)), [target]);
  async function tap(n: number) {
    if (picked.includes(n) || done) return;
    const next = [...picked, n]; setPicked(next);
    if (next.length === target.length) {
      const ok = next.every((v, i) => v === target[i]); setDone(true);
      await recordAttempt('numbers-0-20', ok); if (ok) await addXp(15);
    }
  }
  return (
    <View style={s.wrap}>
      <Text style={s.title}>🚆 قطار الأرقام</Text>
      <Text style={s.sub}>رتّب الأرقام من الأصغر إلى الأكبر ليتحرك القطار</Text>
      <Text style={s.train}>🚂 {picked.map((n) => `[${n}]`).join(' ') || '…'}</Text>
      <View style={s.row}>{shuffled.map((n) => (
        <Pressable key={n} onPress={() => tap(n)} style={[s.choice, picked.includes(n) && s.used]}><Text style={s.choiceText}>{n}</Text></Pressable>))}
      </View>
      {done && <Text style={s.fb}>{picked.every((v, i) => v === target[i]) ? '🎉 تحرك القطار! أحسنت' : '💪 الترتيب الصحيح: ' + target.join('، ')}</Text>}
      <Pressable style={s.next} onPress={() => { setRound(round + 1); setPicked([]); setDone(false); }}><Text style={s.nextText}>قطار جديد</Text></Pressable>
    </View>
  );
}
const s = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: colors.bg, padding: spacing.lg, gap: spacing.md, alignItems: 'center' },
  title: { fontSize: 27, fontWeight: '800', color: colors.text },
  sub: { color: colors.muted, fontSize: 15, textAlign: 'center' },
  train: { fontSize: 24, fontWeight: '700', color: colors.text },
  row: { flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap', justifyContent: 'center' },
  choice: { backgroundColor: colors.card, borderRadius: radii.card, paddingVertical: 14, paddingHorizontal: 20 },
  used: { opacity: 0.35 },
  choiceText: { fontSize: 26, fontWeight: '800', color: colors.text },
  fb: { fontSize: 18, fontWeight: '700', color: colors.text },
  next: { backgroundColor: colors.green, borderRadius: radii.button, paddingVertical: 12, paddingHorizontal: 28 },
  nextText: { color: '#fff', fontSize: 17, fontWeight: '700' },
});
