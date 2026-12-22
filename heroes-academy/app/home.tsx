// ONE HOME (meeting 004): mascot + ONE giant «تابع من حيث وقفت» primary
// action + today's lesson + the 7 textbook subjects in book order.
// ≤1 tap to today's lesson, ≤2 taps to any built lesson (subject → lesson).
// Old worlds/games/stories live as content nodes, not a competing home.
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { colors, radii, spacing } from '../src/theme/colors';
import { getProfile, getRewards, addSessionSeconds } from '../src/components/engineAdapter';
import { levelForXp } from '../src/components/engineAdapter';
import recoveryMeta from '../src/content/recovery/meta.json';
import subjectsMeta from '../src/content/book/subjects-meta.json';
import { getSkillState, isReviewDue, isTestBUnlocked, loadRecoveryStore } from '../src/recovery/progress';
import Hero from '../src/components/Hero';
import { useTextScale } from '../src/components/hooks';
import { versionLineAr } from '../src/version';

type MetaLesson = { id: string; titleAr: string; skillId: string };
const RECOVERY_LESSONS = (recoveryMeta as { lessons: MetaLesson[] }).lessons;
const SUBJECTS = (subjectsMeta as {
  subjects: { id: string; titleAr: string; icon: string; color: string; lessonCount: number; builtCount: number }[];
}).subjects;

const SECONDARY = [
  { route: '/games', icon: '🎮', title: 'الألعاب' },
  { route: '/stories', icon: '📖', title: 'القصص' },
  { route: '/review', icon: '🧠', title: 'مراجعة' },
  { route: '/rewards', icon: '🏆', title: 'جوائزي' },
];

export default function Home() {
  const scale = useTextScale();
  const [xp, setXp] = useState(0);
  const [name, setName] = useState('بطل');
  const [todayRoute, setTodayRoute] = useState('/recovery/lesson/ar-f01');
  const [todayTitle, setTodayTitle] = useState('');
  const [isReview, setIsReview] = useState(false);

  useEffect(() => {
    const start = Date.now();
    // Parallel storage reads (was 8 sequential awaits — meeting 004 C §1.2).
    void Promise.all([getRewards(), getProfile(), loadRecoveryStore()]).then(([rewards, profile, store]) => {
      setXp(rewards.xp);
      if (profile) setName(profile.name);
      const now = new Date();
      const due = RECOVERY_LESSONS.find((l) => {
        const st = getSkillState(store, l.skillId);
        return isTestBUnlocked(st, now) || isReviewDue(st, now);
      });
      const next = RECOVERY_LESSONS.find((l) => getSkillState(store, l.skillId).masteredAt === null)
        ?? RECOVERY_LESSONS[0];
      if (due) {
        setTodayRoute(`/recovery/review/${due.id}`);
        setTodayTitle(due.titleAr);
        setIsReview(true);
      } else if (next) {
        setTodayRoute(`/recovery/lesson/${next.id}`);
        setTodayTitle(next.titleAr);
      }
    }).catch(() => undefined);
    return () => { void addSessionSeconds(Math.round((Date.now() - start) / 1000)); };
  }, []);

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.wrap}>
      <View style={s.hud}>
        <View style={{ flexShrink: 1 }}>
          <Text style={{ fontSize: 16 * scale, fontWeight: '800', color: colors.muted }}>
            ⭐ {xp} XP — {levelForXp(xp)}
          </Text>
          <Text style={{ fontSize: 12 * scale, color: colors.muted }}>{versionLineAr()}</Text>
        </View>
        {/* Meeting 005: parent entry restored — named «ولي الأمر»,
            prominent, ≥48dp, visible without scrolling (was a faint
            adults-only label below the fold that read as broken). PIN gate
            unchanged behind it; settings reachable after PIN. */}
        <Pressable
          focusable
          accessibilityRole="button"
          accessibilityLabel="دخول ولي الأمر: لوحة ولي الأمر والإعدادات"
          accessibilityHint="يفتح لوحة ولي الأمر بعد الرقم السري"
          style={s.parentBtn}
          onPress={() => router.push('/parent' as never)}
        >
          <Text style={{ fontSize: 17 * scale, fontWeight: '900', color: colors.violet }}>
            👨‍👩‍👧 ولي الأمر
          </Text>
        </Pressable>
      </View>

      <Hero mood="idle" size={96} />
      <Text accessibilityRole="header" style={{ fontSize: 28 * scale, fontWeight: '900', color: colors.text, textAlign: 'center' }}>
        🦸 مرحبًا يا {name}!
      </Text>
      <Text style={{ fontSize: 17 * scale, color: colors.muted, textAlign: 'center' }}>
        {isReview ? 'مراجعة اليوم جاهزة يا بطل ⭐' : 'درس اليوم جاهز — اضغط الزر الكبير'}
      </Text>

      <Pressable
        focusable
        accessibilityRole="button"
        accessibilityLabel={`تابع من حيث وقفت: ${todayTitle}`}
        accessibilityHint="يفتح درس اليوم مباشرة بنقرة واحدة"
        style={s.primary}
        onPress={() => router.push(todayRoute as never)}
      >
        <Text style={{ fontSize: 30 * scale, fontWeight: '900', color: '#FFFFFF', textAlign: 'center' }}>
          ▶️ تابع من حيث وقفت
        </Text>
        {todayTitle ? (
          <Text style={{ fontSize: 18 * scale, fontWeight: '700', color: '#FFFFFF', textAlign: 'center' }}>
            {isReview ? '🔁 مراجعة: ' : '📚 درس اليوم: '}{todayTitle}
          </Text>
        ) : null}
      </Pressable>

      <Text accessibilityRole="header" style={{ fontSize: 20 * scale, fontWeight: '900', color: colors.text }}>
        📚 مواد الكتاب — بترتيب الكتاب درسًا درسًا
      </Text>
      <View style={s.subjects}>
        {SUBJECTS.map((sub) => (
          <Pressable
            key={sub.id}
            focusable
            accessibilityRole="button"
            accessibilityLabel={`${sub.titleAr}: ${sub.builtCount} دروس جاهزة من ${sub.lessonCount}`}
            style={[s.subjectCard, { borderColor: sub.color }]}
            onPress={() => router.push(`/subject/${sub.id}` as never)}
          >
            <Text style={{ fontSize: 38 }}>{sub.icon}</Text>
            <Text style={{ fontSize: 17 * scale, fontWeight: '800', color: colors.text, textAlign: 'center' }}>
              {sub.titleAr}
            </Text>
            <Text style={{ fontSize: 13 * scale, color: colors.muted }}>
              {sub.builtCount}/{sub.lessonCount} درسًا
            </Text>
          </Pressable>
        ))}
      </View>

      <View style={s.secondary}>
        {SECONDARY.map((l) => (
          <Pressable
            key={l.route}
            focusable
            accessibilityRole="button"
            accessibilityLabel={l.title}
            style={s.secondaryCard}
            onPress={() => router.push(l.route as never)}
          >
            <Text style={{ fontSize: 28 }}>{l.icon}</Text>
            <Text style={{ fontSize: 15 * scale, fontWeight: '700', color: colors.text }}>{l.title}</Text>
          </Pressable>
        ))}
      </View>

    </ScrollView>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  wrap: { padding: spacing.lg, gap: spacing.md, flexGrow: 1, alignItems: 'stretch' },
  hud: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 48 },
  primary: {
    backgroundColor: colors.green, borderRadius: radii.card, padding: spacing.lg,
    minHeight: 104, alignItems: 'center', justifyContent: 'center', gap: spacing.xs,
    borderWidth: 3, borderColor: '#14532D',
  },
  subjects: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  subjectCard: {
    width: '47%', flexGrow: 1, minHeight: 112, alignItems: 'center', justifyContent: 'center',
    backgroundColor: colors.card, borderRadius: radii.card, borderWidth: 3,
    padding: spacing.md, gap: spacing.xs,
  },
  secondary: { flexDirection: 'row', gap: spacing.sm },
  secondaryCard: {
    flex: 1, minHeight: 72, alignItems: 'center', justifyContent: 'center',
    backgroundColor: colors.card, borderRadius: radii.card, borderWidth: 1,
    borderColor: colors.border, gap: 2, padding: spacing.xs,
  },
  parentBtn: {
    minHeight: 52, minWidth: 148, alignItems: 'center', justifyContent: 'center',
    backgroundColor: colors.card, borderRadius: radii.button, borderWidth: 3,
    borderColor: colors.violet, paddingHorizontal: spacing.md, paddingVertical: spacing.sm,
  },
});
