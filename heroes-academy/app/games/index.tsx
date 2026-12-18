import { View, Text, Pressable, StyleSheet, ScrollView } from 'react-native';
import { router } from 'expo-router';
import { games } from '../../src/content';
import { colors, radii, spacing } from '../../src/theme/colors';
export default function GamesCenter() {
  return (
    <ScrollView contentContainerStyle={s.wrap}>
      <Text style={s.title}>🎮 مركز الألعاب</Text>
      {games.map((g) => (
        <Pressable key={g.id} style={s.card} onPress={() => router.push(g.route as never)}>
          <Text style={s.emoji}>{g.emoji}</Text><Text style={s.line}>{g.title}</Text>
        </Pressable>))}
    </ScrollView>
  );
}
const s = StyleSheet.create({
  wrap: { padding: spacing.lg, gap: spacing.md, backgroundColor: colors.bg },
  title: { fontSize: 28, fontWeight: '800', color: colors.text },
  card: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, backgroundColor: colors.card, borderRadius: radii.card, padding: spacing.lg },
  emoji: { fontSize: 36 }, line: { fontSize: 20, fontWeight: '700', color: colors.text },
});
