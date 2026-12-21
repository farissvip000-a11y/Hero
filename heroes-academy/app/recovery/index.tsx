// Recovery home — «عالم البطل» trial redesign (Role 11 brief, Fariss
// bypass 19:51: trial until his rating on return). Hero scene, HUD,
// one giant «العب الآن!» (1 tap to today's lesson), saturated world
// colors, giant bottom nav. Stars never deducted; pieces by mastery only.
import { useCallback, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { colors, radii, spacing } from '../../src/theme/colors';
import { useTextScale } from '../../src/components/hooks';
import { ConnectionBanner } from '../../src/components/recovery/ConnectionBanner';
import { HeroMascotV2 } from '../../src/components/recovery/HeroMascotV2';
import { getRecoveryLessons, SUBJECT_META } from '../../src/components/recovery/lessons';
import {
  HERO_PIECES,
  getSkillState,
  isPieceUnlocked,
  isReviewDue,
  isTestBUnlocked,
  loadRecoveryStore,
  toEasternDigits,
  type RecoveryStore,
} from '../../src/recovery/progress';
import { emptyStore } from '../../src/engine/recoveryProgress';

// Design Round 2 tokens (CHECKS_V2: WCAG AA measured).
const WORLD = {
  sky: '#2FA8F5',
  play: '#065F46',
  arabic: '#6D28D9',
  math: '#92400E',
  games: '#DB2777',
  gold: '#FFD93D',
  ink: '#0B2A4A',
  nav: '#475569',
};

export default function RecoveryHome() {
  const scale = useTextScale();
  const { width } = useWindowDimensions();
  const tablet = width >= 700;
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
  const unlockedPieces = HERO_PIECES.filter((p) => isPieceUnlocked(store, p)).length;

  function playNow() {
    if (dueLesson) router.push(`/recovery/review/${dueLesson.id}`);
    else if (nextLesson) router.push(`/recovery/lesson/${nextLesson.id}`);
  }

  return (
    <View style={{ flex: 1 }}>
      <ScrollView ref={scrollRef} style={s.screen} contentContainerStyle={s.content}>
        {/* HUD */}
        <View style={s.hud}>
          <Text style={[s.hudText, { fontSize: 20 * scale }]} accessibilityLabel={`نجومك ${store.rewards.stars}`}>
            ⭐ {toEasternDigits(store.rewards.stars)}
          </Text>
          <Text style={[s.hudText, { fontSize: 20 * scale }]} accessibilityLabel={`قطع البطل ${unlockedPieces} من ${HERO_PIECES.length}`}>
            🧩 {toEasternDigits(unlockedPieces)}/{toEasternDigits(HERO_PIECES.length)}
          </Text>
          <Text style={{ fontSize: 11 * scale, color: colors.muted, fontWeight: '700' }}>تجريبي بانتظار تقييم فارس</Text>
        </View>

        {/* Hero world scene */}
        <View style={s.scene} accessibilityLabel="عالم البطل: سماء وشمس وأهرامات ونخلة">
          <Text style={[s.sun, { fontSize: 54 * scale }]}>☀️</Text>
          <Text style={[s.palm, { fontSize: 64 * scale }]}>🌴</Text>
          <Text style={[s.pyramid, { fontSize: 58 * scale }]}>🔺</Text>
          <View style={s.heroWrap}>
            <HeroMascotV2 expression={dueLesson ? 'encouraging' : 'happy'} size={tablet ? 240 : 190} labelAr="البطل يلوّح لك" />
            <View style={s.bubble}>
              <Text style={{ fontSize: 17 * scale, fontWeight: '900', color: WORLD.ink, textAlign: 'center' }}>
                {dueLesson ? 'مراجعة اليوم جاهزة يا بطل! ⭐' : 'أهلًا يا بطل! هيا نلعب ونتعلم 🎉'}
              </Text>
            </View>
          </View>
          <View style={s.ground} />
          <View style={s.growthRow} accessibilityLabel={`نمو عالمك: ${unlockedPieces} من ${HERO_PIECES.length}`}>
            <Text style={{ fontSize: 26 * scale, opacity: unlockedPieces >= 1 ? 1 : 0.25 }}>🌸</Text>
            <Text style={{ fontSize: 26 * scale, opacity: unlockedPieces >= 2 ? 1 : 0.25 }}>🌴</Text>
            <Text style={{ fontSize: 26 * scale, opacity: unlockedPieces >= 3 ? 1 : 0.25 }}>🏠</Text>
            <Text style={{ fontSize: 26 * scale, opacity: unlockedPieces >= 4 ? 1 : 0.25 }}>🌻</Text>
            <Text style={{ fontSize: 26 * scale, opacity: unlockedPieces >= 5 ? 1 : 0.25 }}>🏰</Text>
          </View>
        </View>

        {/* Giant play */}
        <Pressable
          focusable
          accessibilityRole="button"
          accessibilityLabel={dueLesson ? `العب الآن: مراجعة ${dueLesson.titleAr}` : `العب الآن: ${nextLesson?.titleAr ?? ''}`}
          style={s.playBtn}
          onPress={playNow}
        >
          <Text style={{ fontSize: 30 * scale, fontWeight: '900', color: '#FFFFFF' }}>▶️ العب الآن!</Text>
        </Pressable>

        <ConnectionBanner />

        {/* Worlds */}
        <View style={[s.worldsRow, tablet && s.worldsRowTablet]}>
          <WorldCard
            icon={SUBJECT_META.arabic.icon}
            titleAr="العربية"
            color={WORLD.arabic}
            onPress={() => router.push('/recovery/subject/arabic')}
          />
          <WorldCard
            icon={SUBJECT_META.math.icon}
            titleAr="الحساب"
            color={WORLD.math}
            onPress={() => router.push('/recovery/subject/math')}
          />
          <WorldCard
            icon={SUBJECT_META.quran.icon}
            titleAr="القرآن"
            color={WORLD.play}
            onPress={() => router.push('/recovery/subject/quran')}
          />
          <WorldCard
            icon={SUBJECT_META.islamic.icon}
            titleAr="إسلامية"
            color={WORLD.sky}
            onPress={() => router.push('/recovery/subject/islamic')}
          />
          <WorldCard icon="🎮" titleAr="الألعاب" color={WORLD.games} onPress={() => router.push('/recovery/games/letter')} />
        </View>

        <View style={s.gamesRow}>
          <GameCard icon="🔤" titleAr="ابحث عن الحرف" route="/recovery/games/letter" />
          <GameCard icon="🚆" titleAr="قطار العدّ" route="/recovery/games/count" />
          <GameCard icon="🛤️" titleAr="طريق البطل" route="/recovery/games/path" />
        </View>

        <Text accessibilityRole="header" style={{ fontSize: 22 * scale, fontWeight: '900', color: colors.text }}>
          🧩 جوائزي — قطع البطل
        </Text>
        <View style={s.piecesRow}>
          {HERO_PIECES.map((piece) => {
            const unlocked = isPieceUnlocked(store, piece);
            return (
              <View
                key={piece.id}
                style={[s.piece, !unlocked && s.pieceLocked]}
                accessibilityLabel={unlocked ? `${piece.titleAr} — مفتوحة` : `${piece.titleAr} — قادمة عند الإتقان`}
              >
                <Text style={{ fontSize: 40 * scale, opacity: unlocked ? 1 : 0.3 }}>{piece.icon}</Text>
                <Text style={{ fontSize: 13 * scale, fontWeight: '800', color: unlocked ? WORLD.ink : colors.muted, textAlign: 'center' }}>
                  {piece.titleAr}
                </Text>
                <Text style={{ fontSize: 12 * scale, color: colors.muted }}>{unlocked ? 'مفتوحة ✓' : 'قادمة'}</Text>
              </View>
            );
          })}
        </View>

        <Pressable
          focusable
          accessibilityRole="button"
          accessibilityLabel="حالة الاتصال والدروس دون إنترنت"
          style={s.connectionBtn}
          onPress={() => router.push('/recovery/connection')}
        >
          <Text style={{ fontSize: 17 * scale, fontWeight: '800', color: WORLD.sky }}>
            📶 حالة الاتصال والدروس دون إنترنت
          </Text>
        </Pressable>
      </ScrollView>

      {/* Giant bottom nav */}
      <View style={s.bottomNav}>
        <NavItem icon="🏠" labelAr="الرئيسية" onPress={() => scrollRef.current?.scrollTo({ y: 0, animated: true })} />
        <NavItem icon="🎮" labelAr="الألعاب" onPress={() => router.push('/recovery/games/letter')} />
        <NavItem icon="🧩" labelAr="جوائزي" onPress={() => scrollRef.current?.scrollToEnd({ animated: true })} />
        <NavItem icon="🦸" labelAr="البطل" onPress={() => scrollRef.current?.scrollTo({ y: 0, animated: true })} />
      </View>
    </View>
  );
}

function WorldCard({ icon, titleAr, color, onPress }: { icon: string; titleAr: string; color: string; onPress: () => void }) {
  const scale = useTextScale();
  return (
    <Pressable
      focusable
      accessibilityRole="button"
      accessibilityLabel={`افتح عالم ${titleAr}`}
      style={[s.worldCard, { backgroundColor: color }]}
      onPress={onPress}
    >
      <Text style={{ fontSize: 52 * scale }}>{icon}</Text>
      <Text style={{ fontSize: 24 * scale, fontWeight: '900', color: '#FFFFFF' }}>{titleAr}</Text>
    </Pressable>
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

function NavItem({ icon, labelAr, onPress }: { icon: string; labelAr: string; onPress: () => void }) {
  const scale = useTextScale();
  return (
    <Pressable
      focusable
      accessibilityRole="button"
      accessibilityLabel={labelAr}
      style={s.navItem}
      onPress={onPress}
    >
      <Text style={{ fontSize: 30 * scale }}>{icon}</Text>
      <Text style={{ fontSize: 13 * scale, fontWeight: '800', color: colors.text }}>{labelAr}</Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#EAF6FF' },
  content: { padding: spacing.md, gap: spacing.md, paddingBottom: spacing.xl },
  hud: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderRadius: radii.chip,
    borderWidth: 2,
    borderColor: WORLD.gold,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    minHeight: 56,
  },
  hudText: { fontWeight: '900', color: WORLD.ink },
  scene: {
    backgroundColor: WORLD.sky,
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
    minHeight: 76,
    backgroundColor: WORLD.play,
    borderRadius: radii.button,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.md,
  },
  worldsRow: { flexDirection: 'row', gap: spacing.sm },
  worldsRowTablet: { gap: spacing.md },
  growthRow: {
    flexDirection: 'row',
    gap: spacing.md,
    justifyContent: 'center',
    paddingVertical: spacing.xs,
    backgroundColor: '#7ED957',
    alignSelf: 'stretch',
  },
  worldCard: {
    flex: 1,
    minHeight: 140,
    borderRadius: radii.card,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    padding: spacing.sm,
  },
  gamesRow: { flexDirection: 'row', gap: spacing.sm },
  gameCard: {
    flex: 1,
    minHeight: 110,
    backgroundColor: '#FFFFFF',
    borderRadius: radii.card,
    borderWidth: 2,
    borderColor: WORLD.games,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    padding: spacing.sm,
  },
  piecesRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  piece: {
    minWidth: 104,
    minHeight: 104,
    flexGrow: 1,
    backgroundColor: '#FFF7CC',
    borderRadius: radii.card,
    borderWidth: 2,
    borderColor: WORLD.gold,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.sm,
    gap: 2,
  },
  pieceLocked: { backgroundColor: '#FFFFFF', borderColor: colors.border },
  connectionBtn: {
    minHeight: 56,
    backgroundColor: '#FFFFFF',
    borderRadius: radii.button,
    borderWidth: 2,
    borderColor: WORLD.sky,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.md,
  },
  bottomNav: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderTopWidth: 2,
    borderTopColor: WORLD.sky,
    paddingVertical: spacing.xs,
  },
  navItem: { flex: 1, minHeight: 64, alignItems: 'center', justifyContent: 'center', gap: 2 },
});
