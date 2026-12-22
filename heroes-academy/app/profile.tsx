import { useState } from 'react';
import { View, Text, TextInput, Pressable, StyleSheet, ScrollView } from 'react-native';
import { router } from 'expo-router';
import { saveProfile } from '../src/components/engineAdapter';
import Hero from '../src/components/Hero';
import { colors, radii, spacing, MIN_TOUCH } from '../src/theme/colors';
import { ScreenHeader, PrimaryButton } from '../src/components/ui';
import { useTextScale } from '../src/components/hooks';
const AVATARS = ['🦸', '🦊', '🐱', '🚀', '🌟', '🦁'];
export default function Profile() {
  const scale = useTextScale();
  const [name, setName] = useState(''); const [age, setAge] = useState(''); const [grade, setGrade] = useState('الرابع'); const [avatar, setAvatar] = useState(AVATARS[0]);
  async function save() {
    await saveProfile({ name: name.trim() || 'بطل', age: age.trim(), grade, avatar });
    router.replace('/assessment');
  }
  return (
    <ScrollView contentContainerStyle={s.wrap}>
      <ScreenHeader title="من هو بطلنا؟" instructionAr="اكتب اسمك واختر صورتك" />
      <Hero mood="welcome" />
      <Text style={{ fontSize: 15 * scale, color: colors.muted, textAlign: 'center' }}>الاسم اختياري — يمكنك استخدام لقب تحبه. لا تُرسل أي بيانات خارج الجهاز.</Text>
      <TextInput accessibilityLabel="اسم الطفل أو لقبه" style={[s.input, { fontSize: 17 * scale }]} placeholder="اسم الطفل أو لقبه" value={name} onChangeText={setName} />
      <TextInput accessibilityLabel="العمر" style={[s.input, { fontSize: 17 * scale }]} placeholder="العمر" keyboardType="numeric" value={age} onChangeText={setAge} />
      <TextInput accessibilityLabel="الصف الدراسي" style={[s.input, { fontSize: 17 * scale }]} placeholder="الصف الدراسي" value={grade} onChangeText={setGrade} />
      <View style={s.row}>{AVATARS.map((a) => (
        <Pressable key={a} accessibilityLabel={`اختر الصورة ${a}`} accessibilityRole="button" accessibilityState={{ selected: avatar === a }} onPress={() => setAvatar(a)} style={[s.avatar, avatar === a && s.avatarOn]}><Text style={{ fontSize: 30 }}>{a}</Text></Pressable>))}
      </View>
      <PrimaryButton label="ابدأ اختبار المستوى 🎯" onPress={save} />
      <PrimaryButton label="تخطي والبدء من المستوى الأول" color={colors.orange} onPress={async () => { await saveProfile({ name: name.trim() || 'بطل', age, grade, avatar }); router.replace('/home'); }} />
    </ScrollView>
  );
}
const s = StyleSheet.create({
  wrap: { flexGrow: 1, backgroundColor: colors.bg, padding: spacing.lg, gap: spacing.md, justifyContent: 'center' },
  input: { backgroundColor: colors.card, borderRadius: radii.button, padding: 14, textAlign: 'right', minHeight: MIN_TOUCH, color: colors.text, borderWidth: 1, borderColor: colors.border },
  row: { flexDirection: 'row', gap: spacing.sm, justifyContent: 'center', flexWrap: 'wrap' },
  avatar: { backgroundColor: colors.card, borderRadius: radii.card, padding: 10, minWidth: MIN_TOUCH, minHeight: MIN_TOUCH, alignItems: 'center', justifyContent: 'center' },
  avatarOn: { borderWidth: 3, borderColor: colors.violet },
});
