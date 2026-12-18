import { useEffect, useState } from 'react';
import { View, Text, Pressable, StyleSheet, ScrollView } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getRewards, spendCoins, getMasteredSkills, type RewardsState } from '../src/storage/progress';
import { ACHIEVEMENTS, SHOP_ITEMS } from '../src/engine/rewards';
import { levelForXp } from '../src/engine/mastery';
import { colors, radii, spacing } from '../src/theme/colors';
export default function Rewards() {
  const [r, setR] = useState<RewardsState>({ xp: 0, coins: 0, stars: 0 });
  const [mastered, setMastered] = useState(0); const [owned, setOwned] = useState<string[]>([]); const [msg, setMsg] = useState('');
  useEffect(() => { (async () => { setR(await getRewards()); setMastered((await getMasteredSkills()).length); setOwned(JSON.parse((await AsyncStorage.getItem('owned')) ?? '[]') as string[]); })(); }, []);
  async function buy(id: string, price: number) {
    if (owned.includes(id)) return;
    if (await spendCoins(price)) { const next = [...owned, id]; setOwned(next); await AsyncStorage.setItem('owned', JSON.stringify(next)); setR(await getRewards()); setMsg('🎉 مبروك! فتحت مكافأة جديدة'); }
    else setMsg('اجمع عملات أكثر من الدروس والألعاب 💪');
  }
  return (
    <ScrollView contentContainerStyle={s.wrap}>
      <Text style={s.title}>🏆 مكافآتي</Text>
      <View style={s.card}><Text style={s.line}>المستوى: {levelForXp(r.xp)}</Text><Text style={s.line}>⭐ النجوم: {r.stars}   🪙 العملات: {r.coins}   ✨ XP: {r.xp}</Text></View>
      <Text style={s.h}>الأوسمة</Text>
      {ACHIEVEMENTS.map((a) => (<View key={a.id} style={s.card}><Text style={s.line}>{a.emoji} {a.title} {a.test(r.xp, mastered) ? '✅' : '🔒'}</Text></View>))}
      <Text style={s.h}>متجر البطل (عملات افتراضية)</Text>
      {SHOP_ITEMS.map((it) => (
        <Pressable key={it.id} style={s.card} onPress={() => buy(it.id, it.price)}>
          <Text style={s.line}>{it.emoji} {it.title} — {it.price} 🪙 {owned.includes(it.id) ? '✅ عندك' : ''}</Text></Pressable>))}
      {msg ? <Text style={s.msg}>{msg}</Text> : null}
    </ScrollView>
  );
}
const s = StyleSheet.create({
  wrap: { padding: spacing.lg, gap: spacing.md, backgroundColor: colors.bg },
  title: { fontSize: 28, fontWeight: '800', color: colors.text },
  h: { fontSize: 20, fontWeight: '800', color: colors.text, marginTop: spacing.sm },
  card: { backgroundColor: colors.card, borderRadius: radii.card, padding: spacing.md },
  line: { fontSize: 17, color: colors.text, lineHeight: 26 },
  msg: { fontSize: 16, fontWeight: '700', color: colors.text, textAlign: 'center' },
});
