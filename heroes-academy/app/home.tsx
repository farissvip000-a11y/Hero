import { useEffect, useState } from 'react';
import { View, Text, Pressable, StyleSheet, ScrollView } from 'react-native';
import { router } from 'expo-router';
import { colors, radii, spacing, MIN_TOUCH } from '../src/theme/colors';
import { worlds } from '../src/content';
import { getRewards, getProfile, addSessionSeconds, getAllMastery, getDueReviews, getPlacement, levelForXp, getActivityHistory, nextActivityType, firstWinPlan, type SkillEvidence, type ActivityType } from '../src/components/engineAdapter';
import { getSkills, skillTitle, skillRoute, lockedBy, masteredSkillIds, type Skill } from '../src/components/contentAdapter';
import { ScreenHeader, PrimaryButton, CountUpText } from '../src/components/ui';
import { getRecoveryLessons } from '../src/components/recovery/lessons';
import { getSkillState, isReviewDue, isTestBUnlocked, loadRecoveryStore } from '../src/recovery/progress';
import Hero from '../src/components/Hero';
import WorldArt from '../src/components/art/WorldArt';
import { WORLD_THEMES } from '../src/theme/colors';
import { useTextScale, useSessionSettings } from '../src/components/hooks';

function nextStep(all: Record<string, SkillEvidence>, placements: Record<string, string | null>): Skill | null {
  const mastered = masteredSkillIds(all);
  const skills = getSkills();
  for (const domain of ['arabic', 'math', 'english'] as const) {
    const placed = placements[domain];
    const ordered = skills.filter((x) => x.domain === domain).sort((a, b) => a.order - b.order);
    const startIdx = placed ? Math.max(0, ordered.findIndex((x) => x.id === placed)) : 0;
    for (let i = startIdx; i < ordered.length; i++) {
      if (!mastered.has(ordered[i].id) && !lockedBy(ordered[i], mastered)) return ordered[i];
    }
  }
  return skills.find((x) => !mastered.has(x.id)) ?? null;
}

// Fariss 2026-12-21: home felt like a maze with too much competing for a
// grade-4 child's attention. Child links stay visible as a compact grid;
// adult/admin links live behind one quiet toggle at the bottom.
const CHILD_LINKS = [
  { route: '/recovery', emoji: '🦸', title: 'البداية الجديدة' },
  { route: '/stories', emoji: '📖', title: 'قصص القراءة' },
  { route: '/review', emoji: '🧠', title: 'مراجعة ذكية' },
  { route: '/rewards', emoji: '🏆', title: 'مكافآتي' },
];
const ADULT_LINKS = [
  { route: '/progress', emoji: '🗺️', title: 'خريطة التقدم' },
  { route: '/settings', emoji: '⚙️', title: 'الإعدادات' },
  { route: '/parent', emoji: '👨‍👩‍👧', title: 'لوحة ولي الأمر' },
];

/** Compact 2-column child shortcuts (one glance, no long competing list). */
function ChildLinksGrid({ scale }: { scale: number }) {
  return (
    <View style={s.grid}>
      {CHILD_LINKS.map((w) => (
        <Pressable key={w.route} accessibilityLabel={w.title} accessibilityRole="button" style={s.gridCard} onPress={() => router.push(w.route as never)}>
          <Text style={{ fontSize: 30 }}>{w.emoji}</Text>
          <Text style={{ fontSize: 17 * scale, fontWeight: '700', color: colors.text, textAlign: 'center' }}>{w.title}</Text>
        </Pressable>
      ))}
    </View>
  );
}

/** Adult/admin links behind one quiet toggle — out of the child's flow. */
function AdultLinks({ scale, open, onToggle }: { scale: number; open: boolean; onToggle: () => void }) {
  return (
    <View>
      <Pressable accessibilityLabel={open ? 'إخفاء أدوات الكبار' : 'أدوات الكبار والإعدادات'} accessibilityRole="button" accessibilityState={{ expanded: open }} style={s.adultToggle} onPress={onToggle}>
        <Text style={{ fontSize: 15 * scale, fontWeight: '700', color: colors.muted }}>🔒 للكبار: التقدم والإعدادات {open ? '▲' : '▼'}</Text>
      </Pressable>
      {open && ADULT_LINKS.map((w) => (
        <Pressable key={w.route} accessibilityLabel={w.title} accessibilityRole="button" style={[s.card, { marginTop: spacing.sm }]} onPress={() => router.push(w.route as never)}>
          <Text style={{ fontSize: 26 }}>{w.emoji}</Text><Text style={{ fontSize: 17 * scale, fontWeight: '700', color: colors.text }}>{w.title}</Text>
        </Pressable>
      ))}
    </View>
  );
}

export default function Home() {
  const scale = useTextScale();
  const session = useSessionSettings();
  const [xp, setXp] = useState(0); const [name, setName] = useState('بطل');
  const [step, setStep] = useState<Skill | null>(null); const [due, setDue] = useState<string[]>([]);
  const [beginnerAuto, setBeginnerAuto] = useState(true);
  const [suggestion, setSuggestion] = useState<ActivityType | null>(null);
  const [brandNew, setBrandNew] = useState(false);
  const [sameTypeTwice, setSameTypeTwice] = useState(false);
  const [worldsOpen, setWorldsOpen] = useState(false);
  const [adultOpen, setAdultOpen] = useState(false);
  const [todayRoute, setTodayRoute] = useState<string>('/recovery/lesson/ar-f01');
  const [todayTitle, setTodayTitle] = useState<string>('');
  useEffect(() => {
    const start = Date.now();
    (async () => {
      setXp((await getRewards()).xp);
      const p = await getProfile(); if (p) setName(p.name);
      const all = await getAllMastery();
      const placements = { arabic: await getPlacement('arabic'), math: await getPlacement('math'), english: await getPlacement('english') };
      setStep(nextStep(all, placements));
      setDue(await getDueReviews());
      const masteredCount = masteredSkillIds(all).size;
      const placementIncomplete = !placements.arabic || !placements.math || !placements.english;
      setBeginnerAuto(masteredCount < 3 || placementIncomplete);
      const totalAttempts = Object.values(all).reduce((n, ev) => n + ev.attempts, 0);
      setBrandNew(totalAttempts === 0);
      const history = await getActivityHistory();
      setSuggestion(nextActivityType(history));
      setSameTypeTwice(history.length >= 2 && history[history.length - 1] === history[history.length - 2]);
      // QA-009: today's Recovery lesson, wired straight from this home
      // screen (same due/next logic as the Recovery home «العب الآن»).
      const rStore = await loadRecoveryStore();
      const rLessons = getRecoveryLessons();
      const now = new Date();
      const dueLesson = rLessons.find((l) => {
        const st = getSkillState(rStore, l.skillId);
        return isTestBUnlocked(st, now) || isReviewDue(st, now);
      });
      const nextLesson = rLessons.find((l) => getSkillState(rStore, l.skillId).masteredAt === null) ?? rLessons[0];
      if (dueLesson) {
        setTodayRoute(`/recovery/review/${dueLesson.id}`);
        setTodayTitle(`مراجعة: ${dueLesson.titleAr}`);
      } else if (nextLesson) {
        setTodayRoute(`/recovery/lesson/${nextLesson.id}`);
        setTodayTitle(nextLesson.titleAr);
      }
    })();
    return () => { void addSessionSeconds(Math.round((Date.now() - start) / 1000)); };
  }, []);
  const beginner = session.beginnerMode ?? beginnerAuto;
  const showWorlds = !beginner || worldsOpen;

  return (
    <ScrollView contentContainerStyle={s.wrap}>
      <ScreenHeader title="أكاديمية الأبطال" showBack={false} instructionAr={`مرحبًا يا ${name}. تابع خطوتك التالية`} />
      <Hero mood="idle" size={64} />
      <Text style={{ fontSize: 26 * scale, fontWeight: '800', color: colors.text }}>🦸 مرحبًا يا {name}!</Text>
      <Text style={{ fontSize: 16 * scale, color: colors.muted }}>✨ نقاطك: <CountUpText value={xp} style={{ fontSize: 16 * scale, color: colors.muted, fontWeight: '800' }} /> XP — مستواك: {levelForXp(xp)}</Text>

      {beginner && (
        <View style={[s.card, s.playNowCard]} accessibilityLabel={`العب الآن: ${todayTitle}`}>
          <Text style={{ fontSize: 22 * scale, fontWeight: '900', color: colors.text }}>▶️ درس اليوم</Text>
          {todayTitle ? <Text style={{ fontSize: 16 * scale, color: colors.muted }}>{todayTitle}</Text> : null}
          {/* QA-009: ≤2 taps from app home — this button IS tap 1, straight into the lesson. */}
          <PrimaryButton label="العب الآن!" color={colors.green} onPress={() => router.push(todayRoute as never)} accessibilityHint="يفتح درس اليوم مباشرة" />
        </View>
      )}

      {brandNew && (
        <View style={[s.card, s.firstWinCard]}>
          <Text style={{ fontSize: 22 * scale, fontWeight: '900', color: colors.text }}>🎯 أول فوز سريع!</Text>
          <Text style={{ fontSize: 14 * scale, color: colors.muted }}>{firstWinPlan(step ? { startSkillId: step.id } : 'no-letters').titleAr} — أول نجاح خلال دقيقة واحدة</Text>
          <Text style={{ fontSize: 15 * scale, color: colors.muted }}>لعبة حروف سهلة: اسمع الحرف واصطده، وستحتفل بعد أول إجابة.</Text>
          <PrimaryButton label="العب أول لعبة الآن" color={colors.green} onPress={() => router.push(firstWinPlan(step ? { startSkillId: step.id } : 'no-letters').route as never)} accessibilityHint="لعبة قصيرة بأول فوز مضمون خلال دقيقة" />
        </View>
      )}

      {/* One primary action at a time: when a next-step card exists it IS the
          primary; the variety suggestion only appears without it. */}
      {!brandNew && !step && suggestion && suggestion !== 'lesson' && (
        <View style={[s.card, s.suggestCard]}>
          <Text style={{ fontSize: 18 * scale, fontWeight: '800', color: colors.text }}>{sameTypeTwice ? '🔄 وقت تغيير النشاط!' : '🌈 جرّب شيئًا مختلفًا'}</Text>
          <Text style={{ fontSize: 15 * scale, color: colors.muted }}>{suggestion === 'game' ? 'لعبة قصيرة تنعش عقلك وتدرّب مهارة حقيقية.' : suggestion === 'story' ? 'قصة قصيرة ممتعة تقوّي قراءتك.' : 'مراجعة ذكية قصيرة تثبّت ما تعلمته.'}</Text>
          <PrimaryButton label={suggestion === 'game' ? '🎮 إلى الألعاب' : suggestion === 'story' ? '📖 إلى القصص' : '🧠 إلى المراجعة'} color={colors.orange}
            onPress={() => router.push((suggestion === 'game' ? '/games' : suggestion === 'story' ? '/stories' : '/review') as never)} />
        </View>
      )}

      {step && (
        <View style={[s.card, s.nextCard]} accessibilityLabel={`خطوتك التالية: ${step.titleAr}`}>
          <Text style={{ fontSize: 16 * scale, fontWeight: '800', color: colors.violet }}>👣 خطوتك التالية</Text>
          <Text style={{ fontSize: 28 * scale, fontWeight: '900', color: colors.text }}>{step.titleAr}</Text>
          <Text style={{ fontSize: 16 * scale, color: colors.muted }}>{step.descriptionAr}</Text>
          <PrimaryButton label="ابدأ هذه الخطوة" onPress={() => router.push(skillRoute(step.id) as never)} accessibilityHint="يفتح درس خطوتك التالية مباشرة" />
        </View>
      )}

      {due.length > 0 && (
        <View style={[s.card, s.reviewCard]}>
          <Text style={{ fontSize: 16 * scale, fontWeight: '800', color: colors.text }}>🔁 مراجعة اليوم: {due.slice(0, 3).map(skillTitle).join('، ')}{due.length > 3 ? '…' : ''}</Text>
          <PrimaryButton label="ابدأ المراجعة الذكية" color={colors.orange} onPress={() => router.push('/review' as never)} />
        </View>
      )}

      {beginner ? (
        <>
          <Pressable accessibilityLabel={worldsOpen ? 'إخفاء العوالم' : 'استكشف العوالم'} accessibilityRole="button" accessibilityState={{ expanded: worldsOpen }} style={s.card} onPress={() => setWorldsOpen(!worldsOpen)}>
            <Text style={{ fontSize: 32 }}>🧭</Text>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 19 * scale, fontWeight: '800', color: colors.text }}>استكشف العوالم {worldsOpen ? '▲' : '▼'}</Text>
              <Text style={{ fontSize: 14 * scale, color: colors.muted }}>كل العوالم والألعاب هنا متى أردت</Text>
            </View>
          </Pressable>
          {showWorlds && (
            <>
              {worlds.map((w) => (
                <Pressable key={w.id} accessibilityLabel={w.title} accessibilityRole="button" style={[s.worldCard, { backgroundColor: WORLD_THEMES[w.id]?.soft ?? colors.card, borderWidth: 2, borderColor: WORLD_THEMES[w.id]?.accent ?? colors.border }]} onPress={() => router.push(w.route as never)}>
                  <WorldArt world={w.id} height={92} />
                  <View style={s.worldText}><Text style={{ fontSize: 19 * scale, fontWeight: '700', color: colors.text }}>{w.title}</Text><Text style={{ fontSize: 14 * scale, color: colors.muted }}>{w.desc}</Text></View>
                </Pressable>
              ))}
              <ChildLinksGrid scale={scale} />
              <AdultLinks scale={scale} open={adultOpen} onToggle={() => setAdultOpen(!adultOpen)} />
            </>
          )}
        </>
      ) : (
        <>
          <Text style={{ fontSize: 18 * scale, fontWeight: '800', color: colors.text }}>اختر عالمك</Text>
          {worlds.map((w) => (
            <Pressable key={w.id} accessibilityLabel={w.title} accessibilityRole="button" style={[s.worldCard, { backgroundColor: WORLD_THEMES[w.id]?.soft ?? colors.card, borderWidth: 2, borderColor: WORLD_THEMES[w.id]?.accent ?? colors.border }]} onPress={() => router.push(w.route as never)}>
              <WorldArt world={w.id} height={104} />
              <View style={s.worldText}><Text style={{ fontSize: 20 * scale, fontWeight: '700', color: colors.text }}>{w.title}</Text><Text style={{ fontSize: 14 * scale, color: colors.muted }}>{w.desc}</Text></View>
            </Pressable>
          ))}
          <ChildLinksGrid scale={scale} />
          <AdultLinks scale={scale} open={adultOpen} onToggle={() => setAdultOpen(!adultOpen)} />
        </>
      )}
    </ScrollView>
  );
}
const s = StyleSheet.create({
  wrap: { padding: spacing.lg, gap: spacing.md, backgroundColor: colors.bg, flexGrow: 1 },
  card: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, backgroundColor: colors.card, borderRadius: radii.card, padding: spacing.lg, minHeight: MIN_TOUCH },
  worldCard: { flexDirection: 'column', alignItems: 'stretch', backgroundColor: colors.card, borderRadius: radii.card, overflow: 'hidden', minHeight: MIN_TOUCH },
  worldText: { paddingHorizontal: spacing.lg, paddingVertical: spacing.md, gap: 2 },
  reviewCard: { flexDirection: 'column', alignItems: 'stretch', borderWidth: 2, borderColor: colors.gentleWrong, padding: spacing.md },
  nextCard: { flexDirection: 'column', alignItems: 'stretch', borderWidth: 3, borderColor: colors.violet, padding: spacing.xl, gap: spacing.md },
  firstWinCard: { flexDirection: 'column', alignItems: 'stretch', borderWidth: 3, borderColor: colors.success, backgroundColor: colors.correctBg },
  suggestCard: { flexDirection: 'column', alignItems: 'stretch', borderWidth: 2, borderColor: colors.orange, backgroundColor: colors.surfaceAlt },
  playNowCard: { flexDirection: 'column', alignItems: 'stretch', borderWidth: 3, borderColor: colors.green, backgroundColor: colors.correctBg, gap: spacing.sm },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  gridCard: { width: '47%', flexGrow: 1, alignItems: 'center', gap: spacing.xs, backgroundColor: colors.card, borderRadius: radii.card, padding: spacing.md, minHeight: MIN_TOUCH },
  adultToggle: { alignItems: 'center', paddingVertical: spacing.sm, minHeight: MIN_TOUCH, justifyContent: 'center' },
});
