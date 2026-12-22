// Curriculum entry (meeting 004): one ordered subject chooser into the
// textbook maps — no competing long list. Route + done-lesson storage
// preserved (no page/progress loss).
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { colors, radii, spacing } from '../../src/theme/colors';
import subjectsMeta from '../../src/content/book/subjects-meta.json';
import { Breadcrumb } from '../../src/components/Chrome';
import { useTextScale } from '../../src/components/hooks';

export const CURRICULUM_DONE_KEY = 'curriculumDoneLessons';
export async function loadDoneLessons(): Promise<Set<string>> {
  try { const raw = await AsyncStorage.getItem(CURRICULUM_DONE_KEY); return new Set(raw ? JSON.parse(raw) : []); }
  catch { return new Set(); }
}
export async function markLessonDone(id: string): Promise<void> {
  const done = await loadDoneLessons(); done.add(id);
  await AsyncStorage.setItem(CURRICULUM_DONE_KEY, JSON.stringify([...done]));
}

const SUBJECTS = (subjectsMeta as {
  subjects: { id: string; titleAr: string; icon: string; color: string; lessonCount: number; builtCount: number }[];
}).subjects;

export default function CurriculumHome() {
  const scale = useTextScale();
  return (
    <View style={s.screen}>
      <Breadcrumb text="مواد الكتاب — اختر مادتك" />
      <FlatList
        data={SUBJECTS}
        keyExtractor={(x) => x.id}
        contentContainerStyle={s.content}
        initialNumToRender={7}
        ListHeaderComponent={
          <Text accessibilityRole="header" style={{ fontSize: 26 * scale, fontWeight: '900', color: colors.text, textAlign: 'center', paddingBottom: spacing.md }}>
            📚 منهج الصف الرابع
          </Text>
        }
        renderItem={({ item }) => (
          <Pressable
            focusable
            accessibilityRole="button"
            accessibilityLabel={`${item.titleAr}: ${item.builtCount} دروس جاهزة من ${item.lessonCount}`}
            style={[s.card, { borderColor: item.color }]}
            onPress={() => router.push(`/subject/${item.id}` as never)}
          >
            <Text style={{ fontSize: 40 }}>{item.icon}</Text>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 20 * scale, fontWeight: '900', color: colors.text }}>{item.titleAr}</Text>
              <Text style={{ fontSize: 14 * scale, color: colors.muted }}>
                {item.builtCount}/{item.lessonCount} درسًا بترتيب الكتاب
              </Text>
            </View>
            <Text style={{ fontSize: 20 }}>⬅️</Text>
          </Pressable>
        )}
      />
    </View>
  );
}
const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing.lg, gap: spacing.md, paddingBottom: spacing.xl },
  card: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 88, backgroundColor: colors.card, borderRadius: radii.card, borderWidth: 3, padding: spacing.lg },
});
