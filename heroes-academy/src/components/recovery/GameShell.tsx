// Recovery game shell (GAMES_SPECS_01 §0): picture exit button, «؟»
// demo replay, StarFill (star filled segment-by-segment, never
// emptied), and the 5-second ghost-hand DemoOverlay. No text required
// to play; approved-only audio (none in games today → fully visual).
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { colors, radii, spacing, MIN_TOUCH } from '../../theme/colors';
import { useTextScale, useSettings } from '../hooks';
import { HeroMascotV2 } from './HeroMascotV2';

export function StarFill({ filled, total }: { filled: number; total: number }) {
  const scale = useTextScale();
  return (
    <View
      style={s.starRow}
      accessibilityLabel={`نجمة الجولة: ${filled} من ${total} مقاطع مضيئة`}
    >
      {Array.from({ length: total }, (_, i) => (
        <Text key={i} style={{ fontSize: 30 * scale, opacity: i < filled ? 1 : 0.25 }}>
          ⭐
        </Text>
      ))}
    </View>
  );
}

export function RecoveryGameShell({
  titleAr,
  starFilled,
  starTotal,
  onReplayDemo,
  children,
}: {
  titleAr: string;
  starFilled: number;
  starTotal: number;
  onReplayDemo: () => void;
  children: ReactNode;
}) {
  const scale = useTextScale();
  return (
    <View style={s.shell}>
      <View style={s.topRow}>
        <Pressable
          focusable
          accessibilityRole="button"
          accessibilityLabel="الخروج إلى البيت"
          style={s.iconBtn}
          onPress={() => router.replace('/recovery')}
        >
          <Text style={{ fontSize: 24 * scale }}>🏠</Text>
        </Pressable>
        <Text accessibilityRole="header" style={{ flex: 1, fontSize: 20 * scale, fontWeight: '900', color: colors.text, textAlign: 'center' }}>
          {titleAr}
        </Text>
        <Pressable
          focusable
          accessibilityRole="button"
          accessibilityLabel="إعادة عرض طريقة اللعب"
          style={s.iconBtn}
          onPress={onReplayDemo}
        >
          <Text style={{ fontSize: 24 * scale, fontWeight: '900', color: colors.violet }}>؟</Text>
        </Pressable>
      </View>
      <StarFill filled={starFilled} total={starTotal} />
      {children}
    </View>
  );
}

/**
 * 5-second silent demo: a ghost hand drifts to the correct tile and
 * taps it; the hero celebrates. Replayed via the «؟» button.
 */
export function DemoOverlay({
  visible,
  correctLabel,
  options,
  onDone,
}: {
  visible: boolean;
  correctLabel: string;
  options: string[];
  onDone: () => void;
}) {
  const scale = useTextScale();
  const { reduceMotion } = useSettings();
  const handX = useRef(new Animated.Value(0)).current;
  const handY = useRef(new Animated.Value(0)).current;
  const [tapped, setTapped] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setTapped(false);
    handX.setValue(0);
    handY.setValue(0);
    const correctIndex = Math.max(0, options.indexOf(correctLabel));
    const targetX = (correctIndex - (options.length - 1) / 2) * 96;
    const timers: ReturnType<typeof setTimeout>[] = [];
    if (!reduceMotion) {
      Animated.parallel([
        Animated.timing(handX, { toValue: targetX, duration: 1600, useNativeDriver: true }),
        Animated.timing(handY, { toValue: 60, duration: 1600, useNativeDriver: true }),
      ]).start();
    }
    timers.push(setTimeout(() => setTapped(true), reduceMotion ? 400 : 2000));
    timers.push(setTimeout(onDone, 5000));
    return () => timers.forEach(clearTimeout);
  }, [visible, correctLabel, options, handX, handY, onDone, reduceMotion]);

  if (!visible) return null;
  return (
    <View style={s.demoOverlay} accessibilityLabel="عرض طريقة اللعب">
      <Text style={{ fontSize: 20 * scale, fontWeight: '900', color: '#fff', textAlign: 'center' }}>
        👀 شاهد كيف نلعب
      </Text>
      <View style={s.demoTiles}>
        {options.map((opt, i) => (
          <View
            key={i}
            style={[s.demoTile, tapped && opt === correctLabel && s.demoTileCorrect]}
          >
            <Text style={{ fontSize: 40 * scale, fontWeight: '900', color: colors.text }}>{opt}</Text>
            {tapped && opt === correctLabel ? (
              <Text style={{ fontSize: 20 * scale }}>🎉</Text>
            ) : null}
          </View>
        ))}
      </View>
      <HeroMascotV2 expression="thinking" size={96} labelAr="البطل يريك كيف تلعب" />
      <Animated.View
        style={[s.ghostHand, { transform: [{ translateX: handX }, { translateY: handY }] }]}
        accessibilityLabel="يد توضيحية"
      >
        <Text style={{ fontSize: 52 * scale }}>👆</Text>
      </Animated.View>
      <Pressable
        focusable
        accessibilityRole="button"
        accessibilityLabel="ابدأ اللعب"
        style={s.demoStart}
        onPress={onDone}
      >
        <Text style={{ fontSize: 18 * scale, fontWeight: '900', color: '#fff' }}>▶️ العب</Text>
      </Pressable>
    </View>
  );
}

export function GameEndScreen({
  starEarned,
  starFilled,
  starTotal,
  onReplay,
}: {
  starEarned: boolean;
  starFilled: number;
  starTotal: number;
  onReplay: () => void;
}) {
  const scale = useTextScale();
  return (
    <View style={s.endCard}>
      <Text style={{ fontSize: 52 * scale, textAlign: 'center' }}>{starEarned ? '🎉⭐🎉' : '🦸🌟'}</Text>
      <StarFill filled={starFilled} total={starTotal} />
      <Text style={{ fontSize: 21 * scale, fontWeight: '900', color: colors.text, textAlign: 'center', lineHeight: 30 * scale }}>
        {starEarned ? 'كسبت نجمة الجولة يا بطل!' : 'لعبت جيدًا يا بطل!'}
      </Text>
      <Text style={{ fontSize: 15 * scale, color: colors.muted, textAlign: 'center' }}>
        {starEarned ? 'نجومك محفوظة ولا تنقص أبدًا' : 'العب مرة أخرى لتملأ النجمة'}
      </Text>
      <Pressable
        focusable
        accessibilityRole="button"
        accessibilityLabel="العب مجددًا"
        style={[s.endBtn, { backgroundColor: colors.green }]}
        onPress={onReplay}
      >
        <Text style={{ fontSize: 20 * scale, fontWeight: '900', color: '#fff' }}>🔁 العب مجددًا</Text>
      </Pressable>
      <Pressable
        focusable
        accessibilityRole="button"
        accessibilityLabel="العودة إلى البيت"
        style={[s.endBtn, { backgroundColor: colors.violet }]}
        onPress={() => router.replace('/recovery')}
      >
        <Text style={{ fontSize: 20 * scale, fontWeight: '900', color: '#fff' }}>🏠 البيت</Text>
      </Pressable>
    </View>
  );
}

const s = StyleSheet.create({
  shell: { flex: 1, backgroundColor: colors.bg, padding: spacing.lg, gap: spacing.md },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  iconBtn: {
    minHeight: MIN_TOUCH,
    minWidth: MIN_TOUCH,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.button,
    backgroundColor: colors.card,
    borderWidth: 2,
    borderColor: colors.border,
  },
  starRow: { flexDirection: 'row', gap: 4, justifyContent: 'center' },
  demoOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(30,41,59,0.82)',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.lg,
    padding: spacing.lg,
    zIndex: 10,
  },
  demoTiles: { flexDirection: 'row', gap: spacing.md, justifyContent: 'center' },
  demoTile: {
    minWidth: 88,
    minHeight: 96,
    borderRadius: radii.card,
    borderWidth: 3,
    borderColor: colors.border,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.sm,
  },
  demoTileCorrect: { backgroundColor: colors.correctBg, borderColor: colors.success },
  ghostHand: { alignItems: 'center' },
  demoStart: {
    minHeight: 56,
    minWidth: 180,
    borderRadius: radii.button,
    backgroundColor: colors.green,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
  },
  endCard: {
    backgroundColor: colors.card,
    borderRadius: radii.card,
    borderWidth: 2,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.md,
    alignItems: 'center',
  },
  endBtn: {
    minHeight: 60,
    minWidth: 220,
    borderRadius: radii.button,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
  },
});
