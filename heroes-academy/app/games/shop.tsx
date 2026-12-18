import { useMemo, useState } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { recordAttempt, addXp } from '../../src/storage/progress';
import { colors, radii, spacing } from '../../src/theme/colors';
const ITEMS = [{ e: '🍎', name: 'تفاحة', price: 3 }, { e: '🍌', name: 'موزة', price: 2 }, { e: '🧃', name: 'عصير', price: 4 }, { e: '🍞', name: 'خبز', price: 5 }, { e: '🥛', name: 'لبن', price: 3 }];
export default function Shop() {
  const [round, setRound] = useState(0); const [picked, setPicked] = useState<number | null>(null);
  const a = ITEMS[round % ITEMS.length]; const b = ITEMS[(round + 2) % ITEMS.length];
  const total = a.price + b.price;
  const options = useMemo(() => [total, total + 1, Math.max(1, total - 1), total + 2].sort((x, y) => (x % 3) - (y % 3)), [total]);
  async function answer(v: number) {
    if (picked !== null) return; setPicked(v);
    const ok = v === total; await recordAttempt('addition', ok); if (ok) await addXp(10);
  }
  return (
    <View style={s.wrap}>
      <Text style={s.title}>🏪 متجر الأرقام</Text>
      <Text style={s.q}>اشتريت {a.e} {a.name} بـ{a.price} و{b.e} {b.name} بـ{b.price}. كم دفعت؟</Text>
      <View style={s.row}>{options.map((o) => (
        <Pressable key={o} onPress={() => answer(o)} style={[s.choice, picked === o && (o === total ? s.good : s.bad)]}><Text style={s.choiceText}>{o} 🪙</Text></Pressable>))}
      </View>
      {picked !== null && <Text style={s.fb}>{picked === total ? '🎉 حساب صحيح يا بطل!' : `💪 المجموع ${a.price} + ${b.price} = ${total}`}</Text>}
      <Pressable style={s.next} onPress={() => { setRound(round + 1); setPicked(null); }}><Text style={s.nextText}>زبون جديد</Text></Pressable>
    </View>
  );
}
const s = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: colors.bg, padding: spacing.lg, gap: spacing.md, alignItems: 'center' },
  title: { fontSize: 27, fontWeight: '800', color: colors.text },
  q: { fontSize: 20, fontWeight: '700', color: colors.text, textAlign: 'center', lineHeight: 30 },
  row: { flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap', justifyContent: 'center' },
  choice: { backgroundColor: colors.card, borderRadius: radii.card, paddingVertical: 14, paddingHorizontal: 20 },
  good: { backgroundColor: '#BBF7D0' }, bad: { backgroundColor: '#FDE68A' },
  choiceText: { fontSize: 24, fontWeight: '800', color: colors.text },
  fb: { fontSize: 18, fontWeight: '700', color: colors.text },
  next: { backgroundColor: colors.green, borderRadius: radii.button, paddingVertical: 12, paddingHorizontal: 28 },
  nextText: { color: '#fff', fontSize: 17, fontWeight: '700' },
});
