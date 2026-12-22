import { View, Text, Pressable, StyleSheet, ScrollView } from 'react-native';
import { router } from 'expo-router';
import { games } from '../../src/content/worlds';
import { colors, radii, spacing, MIN_TOUCH, WORLD_THEMES, GAME_THEMES } from '../../src/theme/colors';
import { ScreenHeader } from '../../src/components/ui';
import { useTextScale } from '../../src/components/hooks';
import { GAME_SKILL_TITLES } from '../../src/components/contentAdapter';
import GameArt from '../../src/components/art/GameArt';

export default function GamesCenter() {
  const scale = useTextScale();
  return (
    <ScrollView contentContainerStyle={s.wrap}>
      <ScreenHeader title="🎮 مركز الألعاب" instructionAr="اختر لعبة وتدرّب على مهارة" theme={WORLD_THEMES.games} />
      {games.map((g) => (
        <Pressable key={g.id} accessibilityLabel={`${g.title}: ${GAME_SKILL_TITLES[g.id] ?? ''}`} accessibilityRole="button" style={[s.card, { backgroundColor: GAME_THEMES[g.id]?.soft ?? colors.card, borderWidth: 2, borderColor: GAME_THEMES[g.id]?.accent ?? colors.border }]} onPress={() => router.push(g.route as never)}>
          <GameArt game={g.id} size={68} />
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 20 * scale, fontWeight: '700', color: colors.text }}>{g.title}</Text>
            <Text style={{ fontSize: 14 * scale, color: colors.muted }}>🎯 {GAME_SKILL_TITLES[g.id] ?? g.skill}</Text>
          </View>
        </Pressable>))}
    </ScrollView>
  );
}
const s = StyleSheet.create({
  wrap: { padding: spacing.lg, gap: spacing.md, backgroundColor: colors.bg, flexGrow: 1 },
  card: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, backgroundColor: colors.card, borderRadius: radii.card, padding: spacing.lg, minHeight: MIN_TOUCH },
});
