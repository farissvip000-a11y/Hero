// Subject screen (PRODUCT_SPEC_01 §1.3 step 2): the foundation lesson
// with its state and one big «ابدأ» — second tap into lesson content.
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { colors, radii, spacing, WORLD_THEMES } from '../../../src/theme/colors';
import { useTextScale } from '../../../src/components/hooks';
import { PrimaryButton } from '../../../src/components/ui';
import { lessonsBySubject, SUBJECT_META, SKILL_STATUS_AR } from '../../../src/components/recovery/lessons';
import {
  effectiveStatus,
  getSkillState,
  isReviewDue,
  isTestBUnlocked,
  loadRecoveryStore,
  toEasternDigits,
  type RecoveryStore,
} from '../../../src/recovery/progress';
import { emptyStore } from '../../../src/engine/recoveryProgress';

export default function RecoverySubject() {
  const { subject } = useLocalSearchParams<{ subject: string }>();
  const scale = useTextScale();
  const [store, setStore] = useState<RecoveryStore>(emptyStore());
  const subj = subject === 'math' || subject === 'quran' || subject === 'islamic' ? subject : 'arabic';
  const meta = SUBJECT_META[subj];
  const theme = WORLD_THEMES[subj];
  const lessons = lessonsBySubject(subj);
  const now = new Date();

  useFocusEffect(
    useCallback(() => {
      let alive = true;
      void loadRecoveryStore().then((s) => {
        if (alive) setStore(s);
      });
      return () => {
        alive = false;
      };
    }, []),
  );

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content}>
      <View style={s.topRow}>
        <Pressable
          focusable
          accessibilityRole="button"
          accessibilityLabel="رجوع إلى الرئيسية"
          style={s.backBtn}
          onPress={() => router.back()}
        >
          <Text style={{ fontSize: 17 * scale, fontWeight: '800', color: colors.violet }}>⬅️ رجوع</Text>
        </Pressable>
        <Text accessibilityRole="header" style={{ flex: 1, fontSize: 24 * scale, fontWeight: '900', color: colors.text, textAlign: 'center' }}>
          {meta.icon} {meta.titleAr}
        </Text>
        <View style={{ width: 72 }} />
      </View>

      {lessons.map((lesson) => {
        const st = getSkillState(store, lesson.skillId);
        const status = effectiveStatus(st, now);
        const statusMeta = SKILL_STATUS_AR[status];
        const lp = store.lessonProgress[lesson.id];
        const inProgress = lp && lp.phase !== 'done' && st.masteredAt === null;
        const testBReady = isTestBUnlocked(st, now);
        const reviewDue = isReviewDue(st, now);
        return (
          <View key={lesson.id} style={[s.card, { borderColor: theme.accent, backgroundColor: theme.soft }]}>
            <Text style={{ fontSize: 40 * scale, textAlign: 'center' }}>{meta.icon}</Text>
            <Text style={{ fontSize: 24 * scale, fontWeight: '900', color: colors.text, textAlign: 'center' }}>
              {lesson.titleAr}
            </Text>
            <Text style={{ fontSize: 16 * scale, color: colors.muted, textAlign: 'center', lineHeight: 24 * scale }}>
              {lesson.objectiveAr}
            </Text>
            <Text style={{ fontSize: 16 * scale, fontWeight: '800', color: theme.accent, textAlign: 'center' }}>
              {statusMeta.icon} {statusMeta.labelAr}
            </Text>
            {st.testA && (
              <Text style={{ fontSize: 14 * scale, color: colors.muted, textAlign: 'center' }}>
                الاختبار الأول: {toEasternDigits(st.testA.score)} من {toEasternDigits(st.testA.total)}
                {st.testB ? ` — الاختبار الثاني: ${toEasternDigits(st.testB.score)} من ${toEasternDigits(st.testB.total)}` : ''}
              </Text>
            )}
            {(testBReady || reviewDue) && (
              <PrimaryButton
                label={testBReady ? '⭐ اختبار الغد جاهز — العبه الآن' : '🔁 مراجعة اليوم — العبها الآن'}
                color={colors.orange}
                onPress={() => router.push(`/recovery/review/${lesson.id}`)}
              />
            )}
            <PrimaryButton
              label={inProgress ? '▶️ أكمل من حيث توقفت' : st.masteredAt ? 'العب الدرس مرة أخرى' : '▶️ ابدأ'}
              color={theme.accent}
              onPress={() => router.push(`/recovery/lesson/${lesson.id}`)}
            />
            {status === 'not-started' && !store.placementRoutes[lesson.skillId] && (
              <PrimaryButton
                label="🎮 لعبة البداية أولًا؟"
                color={colors.sky}
                onPress={() => router.push(`/recovery/placement/${subj}`)}
              />
            )}
          </View>
        );
      })}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing.lg, gap: spacing.md, paddingBottom: spacing.xl },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  backBtn: {
    minHeight: 48,
    minWidth: 72,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: radii.button,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.sm,
  },
  card: {
    borderRadius: radii.card,
    borderWidth: 3,
    padding: spacing.lg,
    gap: spacing.sm,
  },
});
