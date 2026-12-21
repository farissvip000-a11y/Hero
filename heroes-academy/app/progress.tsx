import { useEffect, useState } from 'react';
import { View, Text, Pressable, StyleSheet, ScrollView } from 'react-native';
import { router } from 'expo-router';
import { colors, radii, spacing, MIN_TOUCH } from '../src/theme/colors';
import { ScreenHeader, SkillStateBadge, PrimaryButton, Card } from '../src/components/ui';
import { useTextScale } from '../src/components/hooks';
import { getAllMastery, getRewards, getDueReviews, getMasteryState, levelForXp, type SkillEvidence } from '../src/components/engineAdapter';
import { getSkills, skillsForDomain, skillRoute, lockedBy, skillTitle, mergedEvidence, masteredSkillIds } from '../src/components/contentAdapter';

const DOMAINS = [
  { id: 'arabic' as const, title: '🔤 العربية' },
  { id: 'math' as const, title: '🔢 الرياضيات' },
  { id: 'english' as const, title: '🌍 الإنجليزية' },
];

export default function ProgressMap() {
  const scale = useTextScale();
  const [all, setAll] = useState<Record<string, SkillEvidence>>({});
  const [xp, setXp] = useState(0);
  const [due, setDue] = useState<string[]>([]);
  useEffect(() => { (async () => { setAll(await getAllMastery()); setXp((await getRewards()).xp); setDue(await getDueReviews()); })(); }, []);
  const mastered = masteredSkillIds(all);
  const skills = getSkills();
  const next = skills.find((sk) => !mastered.has(sk.id) && !lockedBy(sk, mastered));
  const stateFor = (skillId: string) => {
    const sk = skills.find((x) => x.id === skillId);
    return sk ? getMasteryState(mergedEvidence(all, sk)) : getMasteryState(all[skillId]);
  };
  return (
    <ScrollView contentContainerStyle={s.wrap}>
      <ScreenHeader title="🗺️ خريطة تقدمي" instructionAr="خريطة مهاراتك وتقدمك" />
      <Text style={{ fontSize: 17 * scale, color: colors.muted }}>مستواك: {levelForXp(xp)} — {xp} XP</Text>
      {next && (
        <Card>
          <Text style={{ fontSize: 18 * scale, fontWeight: '800', color: colors.text }}>👣 خطوتك التالية: {next.titleAr}</Text>
          <Text style={{ fontSize: 14 * scale, color: colors.muted }}>{next.descriptionAr}</Text>
          <PrimaryButton label="ابدأ الخطوة التالية" onPress={() => router.push(skillRoute(next.id) as never)} />
        </Card>
      )}
      {due.length > 0 && (
        <Card>
          <Text style={{ fontSize: 18 * scale, fontWeight: '800', color: colors.text }}>🔁 تحتاج مراجعة اليوم</Text>
          <Text style={{ fontSize: 15 * scale, color: colors.muted }}>{due.map(skillTitle).join('، ')}</Text>
          <PrimaryButton label="ابدأ المراجعة" color={colors.orange} onPress={() => router.push('/review' as never)} />
        </Card>
      )}
      {DOMAINS.map((d) => (
        <View key={d.id} style={{ gap: spacing.sm }}>
          <Text style={{ fontSize: 20 * scale, fontWeight: '800', color: colors.text }}>{d.title}</Text>
          {skillsForDomain(d.id).map((sk) => {
            const lock = lockedBy(sk, mastered);
            const state = stateFor(sk.id);
            return (
              <Pressable key={sk.id} accessibilityLabel={`${sk.titleAr}${lock ? ` — تُفتح بعد إتقان ${lock.titleAr}` : ''}`} accessibilityRole="button"
                style={[s.skillCard, lock ? s.locked : null]} onPress={() => router.push(skillRoute(lock ? lock.id : sk.id) as never)}>
                <View style={{ flex: 1, gap: 4 }}>
                  <Text style={{ fontSize: 17 * scale, fontWeight: '700', color: colors.text }}>{lock ? '🔒 ' : ''}{sk.titleAr}</Text>
                  <Text numberOfLines={2} style={{ fontSize: 13 * scale, color: colors.muted }}>{lock ? `تُفتح بعد إتقان: ${lock.titleAr}` : sk.descriptionAr}</Text>
                </View>
                <SkillStateBadge state={state} />
              </Pressable>
            );
          })}
        </View>
      ))}
      <Text style={{ fontSize: 14 * scale, color: colors.muted, textAlign: 'center' }}>كل نجمة تقرّبك من لقب أسطورة الأكاديمية 👑 — تقدّمك يقارَن بنفسك فقط، لا بأحد آخر.</Text>
    </ScrollView>
  );
}
const s = StyleSheet.create({
  wrap: { padding: spacing.lg, gap: spacing.md, backgroundColor: colors.bg, flexGrow: 1 },
  skillCard: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, backgroundColor: colors.card, borderRadius: radii.card, padding: spacing.md, minHeight: MIN_TOUCH },
  locked: { opacity: 0.75 },
});
