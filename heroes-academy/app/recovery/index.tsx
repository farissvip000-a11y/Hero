// Recovery home — Design v3 «عالم البطل» (Role 11 round 3; trial until
// Fariss re-rates, design score stays 7). Hero scene, HUD, one giant
// «العب الآن!» (1 tap to today's lesson), v3 subject colors (WCAG AA
// normal text), 12-piece hero board, 5-stage world growth, giant
// bottom nav (68px, 16px labels). Stars never deducted; pieces by
// mastery only. Tablet ≥700: 3-column subject grid, larger targets.
import { useCallback, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { colors, radii, spacing, touchV3, typeV3, v3 } from '../../src/theme/colors';
import { useTextScale } from '../../src/components/hooks';
import { ConnectionBanner } from '../../src/components/recovery/ConnectionBanner';
import { HeroMascotV2 } from '../../src/components/recovery/HeroMascotV2';
import { HeroPieceBoard } from '../../src/components/recovery/HeroPieceBoard';
import { WorldGrowth } from '../../src/components/recovery/WorldGrowth';
import { getRecoveryLessons, SUBJECT_META } from '../../src/components/recovery/lessons';
import {
  HERO_PIECES,
  getSkillState,
  isReviewDue,
  isTestBUnlocked,
  loadRecoveryStore,
  toEasternDigits,
  unlockedPieceCount,
  type RecoveryStore,
} from '../../src/recovery/progress';
import { emptyStore } from '../../src/engine/recoveryProgress';

export default function RecoveryHome() {
  const scale = useTextScale();
  const { width } = useWindowDimensions();
  const tablet = width >= 700;
  // Design v3 unlock scene finale: the just-unlocked piece is
  // highlighted on the board when arriving from a lesson celebration.
  const { highlight } = useLocalSearchParams<{ highlight?: string }>();
  const [store, setStore] = useState<RecoveryStore>(emptyStore());
  const scrollRef = useRef<ScrollView>(null);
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

  const dueLesson = lessons.find((l) => {
    const st = getSkillState(store, l.skillId);
    return isTestBUnlocked(st, now) || isReviewDue(st, now);
  });
  const nextLesson =
    lessons.find((l) => getSkillState(store, l.skillId).masteredAt === null) ?? lessons[0];
  const unlockedPieces = unlockedPieceCount(store);

  function playNow() {
    if (dueLesson) router.push(`/recovery/review/${dueLesson.id}`);
    else if (nextLesson) router.push(`/recovery/lesson/${nextLesson.id}`);
  }

  return (
    <View style={{ flex: 1 }}>
      <ScrollView ref={scrollRef} style={s.screen} contentContainerStyle={[s.content, tablet && s.contentTablet]}>
        {/* HUD */}
        <View style={s.hud}>
          <Text style={[s.hudText, { fontSize: 20 * scale }]} accessibilityLabel={`نجومك ${store.rewards.stars}`}>
            ⭐ {toEasternDigits(store.rewards.stars)}
          </Text>
          <Text style={[s.hudText, { fontSize: 20 * scale }]} accessibilityLabel={`قطع البطل ${unlockedPieces} من ${HERO_PIECES.length}`}>
            🧩 {toEasternDigits(unlockedPieces)}/{toEasternDigits(HERO_PIECES.length)}
          </Text>
          <Text style={{ flex: 1, textAlign: 'center', fontSize: 11 * scale, color: colors.muted, fontWeight: '700' }}>تجريبي بانتظار تقييم فارس</Text>
          <Pressable
            focusable
            accessibilityRole="button"
            accessibilityLabel="منطقة ولي الأمر"
            style={[s.lockBtn, tablet && s.lockBtnTablet]}
            onPress={() => router.push('/parent')}
          >
            <Text style={{ fontSize: 24 * scale }}>🔒</Text>
          </Pressable>
        </View>

        {/* Hero world scene */}
        <View style={s.scene} accessibilityLabel="عالم البطل: سماء وشمس وأهرامات ونخلة">
          <Text style={[s.sun, { fontSize: 54 * scale }]}>☀️</Text>
          <Text style={[s.palm, { fontSize: 64 * scale }]}>🌴</Text>
          <Text style={[s.pyramid, { fontSize: 58 * scale }]}>🔺</Text>
          <View style={s.heroWrap}>
            <HeroMascotV2 expression={dueLesson ? 'encouraging' : 'happy'} size={tablet ? 240 : 190} labelAr="البطل يلوّح لك" />
            <View style={s.bubble}>
              <Text style={{ fontSize: typeV3.bubble * scale, fontWeight: '900', color: v3.ink, textAlign: 'center' }}>
                {dueLesson ? 'مراجعة اليوم!' : 'أهلًا بطل! جاهز؟'}
              </Text>
            </View>
          </View>
          <View style={s.ground} />
        </View>

        <WorldGrowth store={store} />

        {/* Giant play */}
        <Pressable
          focusable
          accessibilityRole="button"
          accessibilityLabel={dueLesson ? `العب الآن: مراجعة ${dueLesson.titleAr}` : `العب الآن: ${nextLesson?.titleAr ?? ''}`}
          style={s.playBtn}
          onPress={playNow}
        >
          <Text style={{ fontSize: typeV3.action * scale, fontWeight: '900', color: '#FFFFFF' }}>▶️ العب الآن!</Text>
          <Text style={{ fontSize: 16 * scale, fontWeight: '800', color: '#FFFFFF' }}>
            {dueLesson ? 'مراجعة اليوم' : (nextLesson?.titleAr ?? '')}
          </Text>
        </Pressable>

        <ConnectionBanner />

        {/* Worlds — 3-column grid (phone 3+2, tablet 3+2 larger) */}
        <View style={s.worldsGrid}>
          <WorldCard icon={SUBJECT_META.arabic.icon} titleAr="العربية" color={v3.ar1} shadow={v3.ar2} tablet={tablet} onPress={() => router.push('/recovery/subject/arabic')} />
          <WorldCard icon={SUBJECT_META.math.icon} titleAr="الحساب" color={v3.ma1} shadow={v3.ma2} tablet={tablet} onPress={() => router.push('/recovery/subject/math')} />
          <WorldCard icon={SUBJECT_META.quran.icon} titleAr="القرآن" color={v3.sc1} shadow={v3.sc2} tablet={tablet} onPress={() => router.push('/recovery/subject/quran')} />
          <WorldCard icon={SUBJECT_META.islamic.icon} titleAr="إسلامية" color={v3.is1} shadow={v3.is2} tablet={tablet} onPress={() => router.push('/recovery/subject/islamic')} />
          <WorldCard icon="🎮" titleAr="الألعاب" color={v3.ga1} shadow={v3.ga2} tablet={tablet} onPress={() => router.push('/recovery/games/letter')} />
        </View>

        <View style={s.gamesRow}>
          <GameCard icon="🔤" titleAr="صيد الحروف" route="/recovery/games/letter" />
          <GameCard icon="🚆" titleAr="قطار العدّ" route="/recovery/games/count" />
          <GameCard icon="🛤️" titleAr="طريق البطل" route="/recovery/games/path" />
        </View>

        <HeroPieceBoard store={store} columns={tablet ? 6 : 4} highlightId={highlight} />

        <Pressable
          focusable
          accessibilityRole="button"
          accessibilityLabel="حالة الاتصال والدروس دون إنترنت"
          style={s.connectionBtn}
          onPress={() => router.push('/recovery/connection')}
        >
          <Text style={{ fontSize: 17 * scale, fontWeight: '800', color: v3.is1 }}>
            📶 حالة الاتصال والدروس دون إنترنت
          </Text>
        </Pressable>
      </ScrollView>

      {/* Giant bottom nav — v3: 68px tall (76 tablet), 16px labels */}
      <View style={[s.bottomNav, { minHeight: tablet ? touchV3.navHeightTablet : touchV3.navHeight }]}>
        <NavItem icon="🏠" labelAr="الرئيسية" active onPress={() => scrollRef.current?.scrollTo({ y: 0, animated: true })} />
        <NavItem icon="🎮" labelAr="الألعاب" onPress={() => router.push('/recovery/games/letter')} />
        <NavItem icon="🧩" labelAr="جوائزي" onPress={() => scrollRef.current?.scrollToEnd({ animated: true })} />
        <NavItem icon="🦸" labelAr="البطل" onPress={() => scrollRef.current?.scrollTo({ y: 0, animated: true })} />
      </View>
    </View>
  );
}

function WorldCard({ icon, titleAr, color, shadow, tablet, onPress }: { icon: string; titleAr: string; color: string; shadow: string; tablet: boolean; onPress: () => void }) {
  const scale = useTextScale();
  return (
    <View style={{ width: '33.333%', padding: 4 }}>
      <Pressable
        focusable
        accessibilityRole="button"
        accessibilityLabel={`افتح عالم ${titleAr}`}
        style={[s.worldCard, { backgroundColor: color, borderBottomColor: shadow }, tablet && s.worldCardTablet]}
        onPress={onPress}
      >
        <Text style={{ fontSize: 52 * scale }}>{icon}</Text>
        <Text style={{ fontSize: 24 * scale, fontWeight: '900', color: '#FFFFFF' }}>{titleAr}</Text>
      </Pressable>
    </View>
  );
}

function GameCard({ icon, titleAr, route }: { icon: string; titleAr: string; route: string }) {
  const scale = useTextScale();
  return (
    <Pressable
      focusable
      accessibilityRole="button"
      accessibilityLabel={`العب ${titleAr}`}
      style={s.gameCard}
      onPress={() => router.push(route as never)}
    >
      <Text style={{ fontSize: 42 * scale }}>{icon}</Text>
      <Text style={{ fontSize: 16 * scale, fontWeight: '800', color: colors.text, textAlign: 'center' }}>
        {titleAr}
      </Text>
    </Pressable>
  );
}

function NavItem({ icon, labelAr, active = false, onPress }: { icon: string; labelAr: string; active?: boolean; onPress: () => void }) {
  const scale = useTextScale();
  return (
    <Pressable
      focusable
      accessibilityRole="button"
      accessibilityLabel={labelAr}
      accessibilityState={{ selected: active }}
      style={[s.navItem, active && s.navItemActive]}
      onPress={onPress}
    >
      <Text style={{ fontSize: typeV3.navIcon * scale }}>{icon}</Text>
      <Text style={{ fontSize: typeV3.nav * scale, fontWeight: '900', color: active ? v3.ar2 : v3.muted }}>{labelAr}</Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#EAF6FF' },
  content: { padding: spacing.md, gap: spacing.md, paddingBottom: spacing.xl },
  contentTablet: { maxWidth: 820, width: '100%', alignSelf: 'center' },
  hud: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderRadius: radii.chip,
    borderWidth: 2,
    borderColor: v3.gold,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    minHeight: 56,
  },
  hudText: { fontWeight: '900', color: v3.ink },
  lockBtn: {
    width: touchV3.lock,
    height: touchV3.lock,
    borderRadius: 26,
    backgroundColor: v3.parentBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lockBtnTablet: { width: 60, height: 60, borderRadius: 30 },
  scene: {
    backgroundColor: v3.sky2,
    borderRadius: radii.card,
    minHeight: 300,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingTop: spacing.md,
  },
  sun: { position: 'absolute', top: 8, insetInlineStart: 10 },
  palm: { position: 'absolute', bottom: 26, insetInlineStart: 4 },
  pyramid: { position: 'absolute', bottom: 26, insetInlineEnd: 6 },
  heroWrap: { alignItems: 'center', gap: spacing.xs, zIndex: 2 },
  bubble: {
    backgroundColor: '#FFFFFF',
    borderRadius: radii.card,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    maxWidth: 320,
  },
  ground: { height: 26, alignSelf: 'stretch', backgroundColor: '#7ED957', marginTop: spacing.sm },
  playBtn: {
    minHeight: 96,
    backgroundColor: v3.play1,
    borderBottomWidth: 8,
    borderBottomColor: v3.playShadow,
    borderRadius: radii.button,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.md,
    gap: 2,
  },
  worldsGrid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -4 },
  worldCard: {
    minHeight: 134,
    borderRadius: radii.card,
    borderBottomWidth: 8,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    padding: spacing.sm,
  },
  worldCardTablet: { minHeight: 174 },
  gamesRow: { flexDirection: 'row', gap: spacing.sm },
  gameCard: {
    flex: 1,
    minHeight: 110,
    backgroundColor: '#FFFFFF',
    borderRadius: radii.card,
    borderWidth: 2,
    borderColor: v3.ga1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    padding: spacing.sm,
  },
  connectionBtn: {
    minHeight: 56,
    backgroundColor: '#FFFFFF',
    borderRadius: radii.button,
    borderWidth: 2,
    borderColor: v3.is1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.md,
  },
  bottomNav: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderTopWidth: 2,
    borderTopColor: v3.sky2,
    paddingVertical: spacing.xs,
    paddingHorizontal: 8,
    gap: 8,
  },
  navItem: { flex: 1, minHeight: 56, alignItems: 'center', justifyContent: 'center', gap: 2, borderRadius: 18, marginHorizontal: 2 },
  navItemActive: { backgroundColor: '#EDE9FE' },
});
