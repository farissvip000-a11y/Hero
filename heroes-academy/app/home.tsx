import { useEffect, useState } from 'react';
import { View, Text, Pressable, StyleSheet, ScrollView } from 'react-native';
import { getRewards, getProfile, addSessionSeconds } from '../src/storage/progress';
import { router } from 'expo-router';
import { colors, radii, spacing } from '../src/theme/colors';
import { worlds } from '../src/content';
export default function Home() {
  const [xp, setXp] = useState(0); const [name, setName] = useState('بطل');
  useEffect(() => { const start = Date.now(); (async () => { setXp((await getRewards()).xp); const p = await getProfile(); if (p) setName(p.name); })();
    return () => { void addSessionSeconds(Math.round((Date.now() - start) / 1000)); }; }, []);
  return (
    <ScrollView contentContainerStyle={s.wrap}>
      <Text style={s.hi}>🦸 مرحبًا يا {name}!</Text>
      <Text style={s.sub}>✨ نقاطك: {xp} XP</Text>
      <Text style={s.sub}>اختر عالمك وابدأ المغامرة</Text>
      {worlds.map((w) => (
        <Pressable key={w.id} style={s.card} onPress={() => router.push(w.route as never)}>
          <Text style={s.emoji}>{w.emoji}</Text>
          <View><Text style={s.title}>{w.title}</Text><Text style={s.desc}>{w.desc}</Text></View>
        </Pressable>
      ))}
      {[{ route: '/stories', emoji: '📖', title: 'قصص القراءة' }, { route: '/review', emoji: '🧠', title: 'مراجعة ذكية' }, { route: '/progress', emoji: '🗺️', title: 'خريطة تقدمي' }, { route: '/rewards', emoji: '🏆', title: 'مكافآتي' }].map((w) => (
        <Pressable key={w.route} style={s.card} onPress={() => router.push(w.route as never)}>
          <Text style={s.emoji}>{w.emoji}</Text><Text style={s.title}>{w.title}</Text>
        </Pressable>))}
    </ScrollView>
  );
}
const s = StyleSheet.create({
  wrap: { padding: spacing.lg, gap: spacing.md, backgroundColor: colors.bg, flexGrow: 1 },
  hi: { fontSize: 28, fontWeight: '800', color: colors.text },
  sub: { fontSize: 16, color: colors.muted },
  card: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, backgroundColor: colors.card, borderRadius: radii.card, padding: spacing.lg },
  emoji: { fontSize: 44 },
  title: { fontSize: 21, fontWeight: '700', color: colors.text },
  desc: { fontSize: 15, color: colors.muted },
});
