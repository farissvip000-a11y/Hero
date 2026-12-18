import { useState } from 'react';
import { View, Text, TextInput, Pressable, StyleSheet } from 'react-native';
import { router } from 'expo-router';
import { saveProfile } from '../src/storage/progress';
import Hero from '../src/components/Hero';
import { colors, radii, spacing } from '../src/theme/colors';
const AVATARS = ['🦸', '🦊', '🐱', '🚀', '🌟', '🦁'];
export default function Profile() {
  const [name, setName] = useState(''); const [age, setAge] = useState(''); const [grade, setGrade] = useState('الرابع'); const [avatar, setAvatar] = useState(AVATARS[0]);
  async function save() {
    await saveProfile({ name: name.trim() || 'بطل', age: age.trim(), grade, avatar });
    router.replace('/assessment');
  }
  return (
    <View style={s.wrap}>
      <Hero mood="welcome" />
      <Text style={s.title}>من هو بطلنا؟</Text>
      <TextInput style={s.input} placeholder="اسم الطفل أو لقبه" value={name} onChangeText={setName} />
      <TextInput style={s.input} placeholder="العمر" keyboardType="numeric" value={age} onChangeText={setAge} />
      <TextInput style={s.input} placeholder="الصف الدراسي" value={grade} onChangeText={setGrade} />
      <View style={s.row}>{AVATARS.map((a) => (
        <Pressable key={a} onPress={() => setAvatar(a)} style={[s.avatar, avatar === a && s.avatarOn]}><Text style={{ fontSize: 30 }}>{a}</Text></Pressable>))}
      </View>
      <Pressable style={s.primary} onPress={save}><Text style={s.btn}>ابدأ اختبار المستوى 🎯</Text></Pressable>
      <Pressable onPress={async () => { await saveProfile({ name: name.trim() || 'بطل', age, grade, avatar }); router.replace('/home'); }}><Text style={s.skip}>تخطي والبدء من المستوى الأول</Text></Pressable>
    </View>
  );
}
const s = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: colors.bg, padding: spacing.lg, gap: spacing.md, justifyContent: 'center' },
  title: { fontSize: 26, fontWeight: '800', color: colors.text, textAlign: 'center' },
  input: { backgroundColor: colors.card, borderRadius: radii.button, padding: 14, fontSize: 17, textAlign: 'right' },
  row: { flexDirection: 'row', gap: spacing.sm, justifyContent: 'center' },
  avatar: { backgroundColor: colors.card, borderRadius: radii.card, padding: 10 },
  avatarOn: { borderWidth: 3, borderColor: colors.violet },
  primary: { backgroundColor: colors.violet, borderRadius: radii.button, paddingVertical: 16, alignItems: 'center' },
  btn: { color: '#fff', fontSize: 19, fontWeight: '700' },
  skip: { textAlign: 'center', color: colors.muted, fontSize: 15 },
});
