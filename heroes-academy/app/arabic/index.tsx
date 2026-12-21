import { useEffect, useState } from 'react';
import { View, Text, Pressable, StyleSheet, FlatList } from 'react-native';
import { router } from 'expo-router';
import { content } from '../../src/content';
import { colors, radii, spacing, MIN_TOUCH, WORLD_THEMES } from '../../src/theme/colors';
import { ScreenHeader, SkillStateBadge } from '../../src/components/ui';
import { useTextScale } from '../../src/components/hooks';
import { getAllMastery, getMasteryState, type MasteryStateName } from '../../src/components/engineAdapter';

const LINKS = [
  { route: '/arabic/harakat', label: '✨ الحركات والمد' },
  { route: '/arabic/phonics', label: '🔊 الصوتيات وفك الرموز' },
  { route: '/arabic/words', label: '🧩 كلماتي 100' },
  { route: '/arabic/dictation', label: '✍️ الإملاء' },
  { route: '/stories', label: '📖 القصص' },
  { route: '/arabic/fluency', label: '📈 طلاقة القراءة' },
];
export default function ArabicWorld() {
  const scale = useTextScale();
  const [states, setStates] = useState<Record<string, MasteryStateName>>({});
  useEffect(() => { (async () => { const all = await getAllMastery(); const out: Record<string, MasteryStateName> = {}; content.arabicLetters.forEach((l) => { out[l.id] = getMasteryState(all[l.id]); }); setStates(out); })(); }, []);
  return (
    <View style={s.wrap}>
      <ScreenHeader title="🔤 عالم العربية" instructionAr="اختر حرفًا أو نشاطًا وابدأ" theme={WORLD_THEMES.arabic} />
      <View style={s.row}>
        {LINKS.map((l) => (
          <Pressable key={l.route} accessibilityLabel={l.label} accessibilityRole="button" style={s.chip} onPress={() => router.push(l.route as never)}>
            <Text style={{ fontSize: 15 * scale, fontWeight: '700', color: colors.text }}>{l.label}</Text>
          </Pressable>
        ))}
      </View>
      <FlatList data={content.arabicLetters} numColumns={4} keyExtractor={(i) => i.id}
        renderItem={({ item }) => (
          <Pressable accessibilityLabel={`حرف ${item.name}`} accessibilityRole="button" style={s.cell} onPress={() => router.push(`/arabic/${item.id}` as never)}>
            <Text style={{ fontSize: 34 * scale, fontWeight: '800', color: colors.violet }}>{item.letter}</Text>
            <Text style={{ fontSize: 18 }}>{item.emoji}</Text>
            {states[item.id] && states[item.id] !== 'not-started' && <SkillStateBadge state={states[item.id]} />}
          </Pressable>)} />
    </View>
  );
}
const s = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: colors.bg, padding: spacing.lg, gap: spacing.md },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: { minHeight: 56, flexBasis: '48%', flexGrow: 1, backgroundColor: colors.gold, borderRadius: radii.chip, paddingHorizontal: 16, justifyContent: 'center', alignItems: 'center' },
  cell: { flex: 1, margin: 6, backgroundColor: colors.card, borderRadius: radii.card, paddingVertical: 12, alignItems: 'center', minHeight: MIN_TOUCH, gap: 2 },
});
