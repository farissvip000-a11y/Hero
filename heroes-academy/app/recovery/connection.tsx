// Connection-state screen (PRODUCT_SPEC_01 §4): Recovery 0.1 lessons
// are bundled in the app (zero download) and work fully offline.
// Audio shows the honest approved count — 0 today means visual mode.
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { colors, radii, spacing, WORLD_THEMES } from '../../src/theme/colors';
import { useTextScale } from '../../src/components/hooks';
import { ConnectionBanner } from '../../src/components/recovery/ConnectionBanner';
import { getRecoveryLessons, SUBJECT_META, SKILL_STATUS_AR } from '../../src/components/recovery/lessons';
import { canUseInLesson, isApprovedClip, RECOVERY_AUDIO_MODE } from '../../src/audio/approval';
import {
  effectiveStatus,
  getSkillState,
  lessonAvailability,
  loadRecoveryStore,
  toEasternDigits,
  type RecoveryStore,
} from '../../src/recovery/progress';
import { emptyStore } from '../../src/engine/recoveryProgress';

export default function RecoveryConnection() {
  const scale = useTextScale();
  const [store, setStore] = useState<RecoveryStore>(emptyStore());
  const lessons = getRecoveryLessons();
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
          accessibilityLabel="رجوع"
          style={s.backBtn}
          onPress={() => router.back()}
        >
          <Text style={{ fontSize: 17 * scale, fontWeight: '800', color: colors.violet }}>⬅️ رجوع</Text>
        </Pressable>
        <Text accessibilityRole="header" style={{ flex: 1, fontSize: 20 * scale, fontWeight: '900', color: colors.text, textAlign: 'center' }}>
          📶 حالة الاتصال
        </Text>
        <View style={{ width: 72 }} />
      </View>

      <ConnectionBanner detailed />

      <View style={s.infoCard}>
        <Text style={{ fontSize: 17 * scale, fontWeight: '800', color: colors.text }}>
          كيف يعمل التطبيق دون إنترنت؟
        </Text>
        <Text style={{ fontSize: 15 * scale, color: colors.muted, lineHeight: 23 * scale }}>
          دروس هذا الإصدار مضمّنة داخل التطبيق نفسه — لا تنزيل ولا انتظار، وتعمل كاملة دون إنترنت: التعليم والتدريب والاختبارات والألعاب وحفظ التقدم. الإنترنت يحتاج فقط لتنزيل دروس أو صوت جديد في المستقبل. داخل الدروس تُشغَّل الأصوات المعتمدة بشريًا، وفي هذا الإصدار التجريبي أيضًا الأصوات البشرية المتحقق منها آليًا (تلاوة القارئ الرسمي وأسماء الحروف والحركات) موسومة «تحقق آلي — اعتماد فارس النهائي عند عودته»؛ وحتى يُعتمد باقي الصوت، تتعلّم بالصور واللمس.
        </Text>
      </View>

      <Text accessibilityRole="header" style={{ fontSize: 19 * scale, fontWeight: '900', color: colors.text }}>
        الدروس على هذا الجهاز
      </Text>

      {lessons.map((lesson) => {
        // Build-flag gate: trial builds count approved + machine-
        // verified clips (Quran reciter + non-Quran human recordings);
        // final builds count approved only.
        const avail = lessonAvailability(lesson.audioKeys, (key) => canUseInLesson(key, RECOVERY_AUDIO_MODE));
        const humanApproved = lesson.audioKeys.filter((k) => isApprovedClip(k)).length;
        const machineVerifiedOnly = avail.audioReady && humanApproved < avail.audioTotal;
        const st = getSkillState(store, lesson.skillId);
        const statusMeta = SKILL_STATUS_AR[effectiveStatus(st, now)];
        const theme = WORLD_THEMES[lesson.subject];
        return (
          <View key={lesson.id} style={[s.lessonCard, { borderColor: theme.accent }]}>
            <Text style={{ fontSize: 18 * scale, fontWeight: '800', color: colors.text }}>
              {SUBJECT_META[lesson.subject].icon} {lesson.titleAr}
            </Text>
            <Text style={{ fontSize: 15 * scale, fontWeight: '700', color: colors.success, lineHeight: 22 * scale }}>
              ✅ مضمّن في التطبيق — يعمل دون إنترنت
            </Text>
            <Text style={{ fontSize: 14 * scale, color: colors.muted, lineHeight: 21 * scale }}>
              {avail.audioTotal === 0
                ? 'لا يحتاج هذا الدرس إلى صوت — أنشطة بصرية فقط.'
                : machineVerifiedOnly
                  ? `تلاوة القارئ جاهزة للتجربة (${toEasternDigits(avail.audioApproved)} من ${toEasternDigits(avail.audioTotal)}) — تحقق آلي، قبول فارس النهائي معلّق.`
                  : avail.audioReady
                    ? `الصوت المعتمد جاهز (${toEasternDigits(avail.audioApproved)} من ${toEasternDigits(avail.audioTotal)}).`
                    : `الصوت المعتمد: ${toEasternDigits(avail.audioApproved)} من ${toEasternDigits(avail.audioTotal)} — الدرس يعمل بالصور حتى يُسجَّل الصوت الصحيح ويُعتمد.`}
            </Text>
            <Text style={{ fontSize: 14 * scale, color: colors.muted }}>
              {statusMeta.icon} {statusMeta.labelAr}
            </Text>
            <Pressable
              focusable
              accessibilityRole="button"
              accessibilityLabel={`فتح درس ${lesson.titleAr}`}
              style={[s.openBtn, { backgroundColor: theme.accent }]}
              onPress={() => router.push(`/recovery/lesson/${lesson.id}`)}
            >
              <Text style={{ fontSize: 16 * scale, fontWeight: '800', color: '#fff' }}>افتح الدرس</Text>
            </Pressable>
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
  infoCard: {
    backgroundColor: colors.card,
    borderRadius: radii.card,
    borderWidth: 2,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.sm,
  },
  lessonCard: {
    backgroundColor: colors.card,
    borderRadius: radii.card,
    borderWidth: 2,
    padding: spacing.md,
    gap: spacing.sm,
  },
  openBtn: {
    minHeight: 52,
    borderRadius: radii.button,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
  },
});
