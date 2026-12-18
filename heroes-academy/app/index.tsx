import { View, Text, Pressable, StyleSheet } from 'react-native';
import { router } from 'expo-router';
import { getProfile } from '../src/storage/progress';
import Hero from '../src/components/Hero';
import { colors, radii, spacing } from '../src/theme/colors';
export default function Welcome() {
  return (
    <View style={s.wrap}>
      <Hero mood="welcome" size={96} />
      <Text style={s.title}>أكاديمية الأبطال</Text>
      <Text style={s.sub}>أهلاً بك يا بطل!{'\n'}كل يوم تتعلم حاجة جديدة، كل يوم بتصبح بطلاً!</Text>
      <Pressable style={s.primary} onPress={async () => { const p = await getProfile(); router.push(p ? '/home' : '/profile'); }}><Text style={s.btnText}>ابدأ رحلتي 🚀</Text></Pressable>
      <Pressable style={s.secondary} onPress={() => router.push('/parent')}><Text style={s.btnTextDark}>دخول ولي الأمر</Text></Pressable>
    </View>
  );
}
const s = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center', padding: spacing.lg, gap: spacing.md },
  hero: { fontSize: 96 },
  title: { fontSize: 34, fontWeight: '800', color: colors.text },
  sub: { fontSize: 17, color: colors.muted, textAlign: 'center', lineHeight: 26 },
  primary: { backgroundColor: colors.violet, borderRadius: radii.button, paddingVertical: 16, paddingHorizontal: 44 },
  secondary: { backgroundColor: colors.card, borderRadius: radii.button, paddingVertical: 14, paddingHorizontal: 36, borderWidth: 2, borderColor: colors.sky },
  btnText: { color: '#fff', fontSize: 20, fontWeight: '700' },
  btnTextDark: { color: colors.text, fontSize: 17, fontWeight: '700' },
});
