import { View, Text, Pressable, StyleSheet, FlatList } from 'react-native';
import { router } from 'expo-router';
import { content } from '../../src/content';
import { colors, radii, spacing } from '../../src/theme/colors';
export default function ArabicWorld() {
  return (
    <View style={s.wrap}>
      <Text style={s.title}>🔤 عالم العربية</Text>
      <View style={s.row}>
        <Pressable style={s.chip} onPress={() => router.push('/arabic/harakat' as never)}><Text style={s.chipText}>✨ الحركات والمد</Text></Pressable>
        <Pressable style={s.chip} onPress={() => router.push('/arabic/words' as never)}><Text style={s.chipText}>🧩 كلماتي 100</Text></Pressable>
        <Pressable style={s.chip} onPress={() => router.push('/stories' as never)}><Text style={s.chipText}>📖 القصص</Text></Pressable>
      </View>
      <FlatList data={content.arabicLetters} numColumns={4} keyExtractor={(i) => i.id}
        renderItem={({ item }) => (
          <Pressable style={s.cell} onPress={() => router.push(`/arabic/${item.id}` as never)}>
            <Text style={s.letter}>{item.letter}</Text><Text style={s.emoji}>{item.emoji}</Text>
          </Pressable>)} />
    </View>
  );
}
const s = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: colors.bg, padding: spacing.lg },
  title: { fontSize: 26, fontWeight: '800', color: colors.text, marginBottom: spacing.md },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginBottom: spacing.md },
  chip: { backgroundColor: colors.gold, borderRadius: radii.chip, paddingVertical: 10, paddingHorizontal: 16 },
  chipText: { fontSize: 15, fontWeight: '700', color: colors.text },
  cell: { flex: 1, margin: 6, backgroundColor: colors.card, borderRadius: radii.card, paddingVertical: 14, alignItems: 'center' },
  letter: { fontSize: 34, fontWeight: '800', color: colors.violet },
  emoji: { fontSize: 20 },
});
