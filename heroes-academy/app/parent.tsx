import { useEffect, useState } from 'react';
import { View, Text, TextInput, Pressable, StyleSheet, ScrollView, Share } from 'react-native';
import { content } from '../src/content';
import { getProfile, getRewards, getAllMastery, getMasteredSkills, getWeakSkills, getTotalMinutes, hasParentPin, setParentPin, checkParentPin, resetAllProgress, masteryScore, type Profile, type RewardsState, type SkillProgress } from '../src/storage/progress';
import { levelForXp } from '../src/engine/mastery';
import { colors, radii, spacing } from '../src/theme/colors';

function skillName(id: string): string {
  const letter = content.arabicLetters.find((l) => l.id === id); if (letter) return `حرف ${letter.name}`;
  const en = content.englishLetters.find((l) => l.id === id); if (en) return `Letter ${en.upper}`;
  const names: Record<string, string> = { 'numbers-0-20': 'الأرقام', addition: 'الجمع', subtraction: 'الطرح', multiplication: 'الضرب', division: 'القسمة', fractions: 'الكسور', 'arabic-words': 'الكلمات', reading: 'القراءة' };
  return names[id] ?? id;
}
export default function Parent() {
  const [unlocked, setUnlocked] = useState(false); const [pin, setPin] = useState(''); const [pinExists, setPinExists] = useState(true);
  const [profile, setProfile] = useState<Profile | null>(null); const [r, setR] = useState<RewardsState>({ xp: 0, coins: 0, stars: 0 });
  const [mastered, setMastered] = useState<string[]>([]); const [weak, setWeak] = useState<string[]>([]); const [minutes, setMinutes] = useState(0);
  const [all, setAll] = useState<Record<string, SkillProgress>>({}); const [msg, setMsg] = useState('');
  useEffect(() => { (async () => { setPinExists(await hasParentPin()); })(); }, []);
  async function load() {
    setProfile(await getProfile()); setR(await getRewards()); setMastered(await getMasteredSkills());
    setWeak(await getWeakSkills()); setMinutes(await getTotalMinutes()); setAll(await getAllMastery());
  }
  async function submitPin() {
    if (pin.length < 4) { setMsg('أدخل رقمًا من 4 أرقام على الأقل'); return; }
    if (!pinExists) { await setParentPin(pin); setPinExists(true); setUnlocked(true); await load(); }
    else if (await checkParentPin(pin)) { setUnlocked(true); await load(); }
    else setMsg('الرقم غير صحيح');
  }
  if (!unlocked) return (
    <View style={s.wrap}>
      <Text style={s.title}>🔐 لوحة ولي الأمر</Text>
      <Text style={s.sub}>{pinExists ? 'أدخل الرقم السري' : 'أنشئ رقمًا سريًا لحماية اللوحة'}</Text>
      <TextInput style={s.input} keyboardType="numeric" secureTextEntry value={pin} onChangeText={setPin} placeholder="••••" />
      {msg ? <Text style={s.msg}>{msg}</Text> : null}
      <Pressable style={s.primary} onPress={submitPin}><Text style={s.btn}>دخول</Text></Pressable>
    </View>);
  const report = `تقرير ${profile?.name ?? 'الطفل'} — أكاديمية الأبطال\nالمستوى: ${levelForXp(r.xp)} | XP: ${r.xp} | وقت التعلم: ${minutes} دقيقة\nمهارات متقنة: ${mastered.map(skillName).join('، ') || 'لا شيء بعد'}\nمهارات تحتاج تقوية: ${weak.map(skillName).join('، ') || 'لا شيء'}\nتوصية: جلسة قصيرة يوميًا من المهارات الضعيفة مع مراجعة ذكية.`;
  return (
    <ScrollView contentContainerStyle={s.wrap}>
      <Text style={s.title}>👨‍👩‍👧 لوحة ولي الأمر</Text>
      <View style={s.card}>
        <Text style={s.line}>الطفل: {profile?.avatar} {profile?.name ?? 'بطل'} — الصف {profile?.grade ?? 'الرابع'}</Text>
        <Text style={s.line}>المستوى: {levelForXp(r.xp)} | XP: {r.xp} | ⭐ {r.stars} | 🪙 {r.coins}</Text>
        <Text style={s.line}>وقت التعلم الكلي: {minutes} دقيقة</Text>
      </View>
      <View style={s.card}><Text style={s.h}>✅ مهارات متقنة</Text><Text style={s.line}>{mastered.length ? mastered.map(skillName).join('، ') : 'لا شيء بعد — كل بطل يبدأ من خطوة'}</Text></View>
      <View style={s.card}><Text style={s.h}>💪 مهارات تحتاج تقوية</Text>
        {weak.length ? weak.map((id) => <Text key={id} style={s.line}>{skillName(id)} — دقة {Math.round(masteryScore(all[id]) * 100)}%</Text>) : <Text style={s.line}>لا مهارات ضعيفة مسجلة</Text>}
      </View>
      <View style={s.card}><Text style={s.h}>🎯 توصية الدرس القادم</Text><Text style={s.line}>{weak.length ? `ابدأ بمراجعة: ${skillName(weak[0])} ثم لعبة قصيرة` : 'تابع الدرس التالي في عالم العربية'}</Text></View>
      <Pressable style={s.primary} onPress={() => Share.share({ message: report })}><Text style={s.btn}>تصدير التقرير</Text></Pressable>
      <Pressable style={s.danger} onPress={async () => { await resetAllProgress(); await load(); setMsg('تمت إعادة ضبط التقدم'); }}><Text style={s.btn}>إعادة ضبط التقدم</Text></Pressable>
      {msg ? <Text style={s.msg}>{msg}</Text> : null}
    </ScrollView>);
}
const s = StyleSheet.create({
  wrap: { padding: spacing.lg, gap: spacing.md, backgroundColor: colors.bg, flexGrow: 1, justifyContent: 'center' },
  title: { fontSize: 27, fontWeight: '800', color: colors.text },
  sub: { color: colors.muted, fontSize: 16 },
  input: { backgroundColor: colors.card, borderRadius: radii.button, padding: 14, fontSize: 22, textAlign: 'center' },
  primary: { backgroundColor: colors.violet, borderRadius: radii.button, paddingVertical: 14, alignItems: 'center' },
  danger: { backgroundColor: colors.orange, borderRadius: radii.button, paddingVertical: 14, alignItems: 'center' },
  btn: { color: '#fff', fontSize: 17, fontWeight: '700' },
  msg: { color: colors.text, fontSize: 15, textAlign: 'center' },
  card: { backgroundColor: colors.card, borderRadius: radii.card, padding: spacing.md, gap: 6 },
  h: { fontSize: 18, fontWeight: '800', color: colors.text },
  line: { fontSize: 16, color: colors.text, lineHeight: 25 },
});
