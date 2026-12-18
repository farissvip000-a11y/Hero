import { useMemo, useState } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { content } from '../../src/content';
import { recordAttempt, addXp } from '../../src/storage/progress';
import { colors, radii, spacing } from '../../src/theme/colors';
interface Card { key: string; pair: string; label: string; }
function buildCards(round: number): Card[] {
  const picked = content.arabicLetters.slice(round % 10, (round % 10) + 4);
  const cards: Card[] = [];
  picked.forEach((l) => { cards.push({ key: `${l.id}-letter`, pair: l.id, label: l.letter }); cards.push({ key: `${l.id}-emoji`, pair: l.id, label: l.emoji }); });
  return cards.sort((a, b) => (a.key.charCodeAt(3) % 7) - (b.key.charCodeAt(3) % 7));
}
export default function Memory() {
  const [round, setRound] = useState(0); const [open, setOpen] = useState<string[]>([]); const [matched, setMatched] = useState<string[]>([]); const [moves, setMoves] = useState(0);
  const cards = useMemo(() => buildCards(round), [round]);
  async function tap(c: Card) {
    if (open.includes(c.key) || matched.includes(c.pair) || open.length >= 2) return;
    const next = [...open, c.key]; setOpen(next);
    if (next.length === 2) {
      setMoves(moves + 1);
      const [a, b] = next.map((k) => cards.find((x) => x.key === k)!);
      const ok = a.pair === b.pair;
      await recordAttempt('arabic-letters', ok);
      if (ok) { const m = [...matched, a.pair]; setMatched(m); await addXp(5); if (m.length === 4) await addXp(20); }
      setTimeout(() => setOpen([]), 800);
    }
  }
  return (
    <View style={s.wrap}>
      <Text style={s.title}>🃏 لعبة الذاكرة</Text>
      <Text style={s.sub}>طابق الحرف مع صورته — المحاولات: {moves}</Text>
      <View style={s.grid}>{cards.map((c) => {
        const visible = open.includes(c.key) || matched.includes(c.pair);
        return (<Pressable key={c.key} style={[s.card, matched.includes(c.pair) && s.done]} onPress={() => tap(c)}><Text style={s.cardText}>{visible ? c.label : '؟'}</Text></Pressable>);
      })}</View>
      {matched.length === 4 && <Text style={s.fb}>🎉 فزت يا بطل!</Text>}
      <Pressable style={s.next} onPress={() => { setRound(round + 1); setOpen([]); setMatched([]); setMoves(0); }}><Text style={s.nextText}>جولة جديدة</Text></Pressable>
    </View>
  );
}
const s = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: colors.bg, padding: spacing.lg, gap: spacing.md, alignItems: 'center' },
  title: { fontSize: 27, fontWeight: '800', color: colors.text },
  sub: { color: colors.muted, fontSize: 15 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, justifyContent: 'center' },
  card: { width: 76, height: 92, backgroundColor: colors.violet, borderRadius: radii.card, alignItems: 'center', justifyContent: 'center' },
  done: { backgroundColor: '#BBF7D0' },
  cardText: { fontSize: 34, fontWeight: '800', color: '#fff' },
  fb: { fontSize: 19, fontWeight: '700', color: colors.text },
  next: { backgroundColor: colors.green, borderRadius: radii.button, paddingVertical: 12, paddingHorizontal: 28 },
  nextText: { color: '#fff', fontSize: 17, fontWeight: '700' },
});
