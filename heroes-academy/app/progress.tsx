import { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import { content } from '../src/content';
import { getAllMastery, getRewards, masteryScore, isMastered, type SkillProgress } from '../src/storage/progress';
import { levelForXp } from '../src/engine/mastery';
import { colors, radii, spacing } from '../src/theme/colors';
function pct(ids: string[], all: Record<string, SkillProgress>): number {
  if (!ids.length) return 0;
  const done = ids.filter((id) => all[id] && isMastered(all[id])).length;
  return Math.round((done / ids.length) * 100);
}
export default function ProgressMap() {
  const [all, setAll] = useState<Record<string, SkillProgress>>({}); const [xp, setXp] = useState(0);
  useEffect(() => { (async () => { setAll(await getAllMastery()); setXp((await getRewards()).xp); })(); }, []);
  const rows = [
    { title: '🔤 الحروف العربية', ids: content.arabicLetters.map((l) => l.id) },
    { title: '🌍 الحروف الإنجليزية', ids: content.englishLetters.map((l) => l.id) },
    { title: '🔢 الرياضيات', ids: ['numbers-0-20', 'addition', 'subtraction', 'multiplication', 'division', 'fractions'] },
  ];
  return (
    <ScrollView contentContainerStyle={s.wrap}>
      <Text style={s.title}>🗺️ خريطة تقدمي</Text>
      <Text style={s.sub}>مستواك: {levelForXp(xp)} — {xp} XP</Text>
      {rows.map((r) => { const p = pct(r.ids, all); return (
        <View key={r.title} style={s.card}>
          <Text style={s.line}>{r.title}: {p}%</Text>
          <View style={s.barBg}><View style={[s.bar, { width: `${Math.max(p, 4)}%` }]} /></View>
        </View>); })}
      <Text style={s.sub}>كل نجمة تقرّبك من لقب أسطورة الأكاديمية 👑</Text>
    </ScrollView>
  );
}
const s = StyleSheet.create({
  wrap: { padding: spacing.lg, gap: spacing.md, backgroundColor: colors.bg },
  title: { fontSize: 28, fontWeight: '800', color: colors.text },
  sub: { fontSize: 16, color: colors.muted },
  card: { backgroundColor: colors.card, borderRadius: radii.card, padding: spacing.md, gap: 8 },
  line: { fontSize: 17, fontWeight: '700', color: colors.text },
  barBg: { height: 16, backgroundColor: '#E2E8F0', borderRadius: 999 },
  bar: { height: 16, backgroundColor: colors.green, borderRadius: 999 },
});
