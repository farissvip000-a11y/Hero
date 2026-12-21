// Lesson-complete sequence (Design v3, motion-v3 §1): one 2.2s
// timeline — 0.0 star burst → 0.4 hero jump (celebrating) → 0.9 piece
// fly-in (when a piece was just unlocked) → 1.5 world growth → 2.2
// proud hero. Star burst has three tiers (answer / lesson / mastery)
// so the child can tell «I answered» from «I mastered».
// Reduced-motion variant: everything appears statically at once —
// same stars, same piece, same text, no jump/fly/confetti.
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, StyleSheet, Text, View } from 'react-native';
import { radii, spacing, v3 } from '../../theme/colors';
import { useTextScale } from '../hooks';
import { HeroMascotV2 } from './HeroMascotV2';
import { WORLD_GROWTH_STAGES, toEasternDigits, type HeroPiece } from '../../recovery/progress';

export type BurstTier = 'answer' | 'lesson' | 'mastery';

const TIER_PARTICLES: Record<BurstTier, string[]> = {
  answer: ['⭐', '✨', '🌟', '⭐', '✨', '💛', '⭐'],
  lesson: ['⭐', '🎉', '✨', '🎈', '🌟', '💛', '🎊', '⭐', '✨', '🎈', '🌟', '🎉', '⭐', '✨'],
  mastery: ['🏆', '⭐', '🎉', '✨', '🌟', '💛', '🎊', '⭐', '✨', '🎈', '🌟', '🎉', '⭐', '✨', '🏆', '⭐', '🎉', '🌟', '✨', '💛', '⭐'],
};

function Particle({ emoji, index, total, delay }: { emoji: string; index: number; total: number; delay: number }) {
  const anim = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(anim, {
      toValue: 1,
      duration: 900 + (index % 5) * 120,
      delay,
      useNativeDriver: true,
    }).start();
  }, [anim, index, delay]);
  const angle = (index / total) * Math.PI * 2;
  const dist = 52 + (index % 4) * 16;
  const tx = anim.interpolate({ inputRange: [0, 1], outputRange: [0, Math.cos(angle) * dist] });
  const ty = anim.interpolate({
    inputRange: [0, 0.6, 1],
    outputRange: [0, Math.sin(angle) * dist - 16, Math.sin(angle) * dist + 30],
  });
  const opacity = anim.interpolate({ inputRange: [0, 0.15, 0.75, 1], outputRange: [0, 1, 1, 0] });
  const scale = anim.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0.4, 1.2, 0.85] });
  return (
    <Animated.Text style={[s.particle, { opacity, transform: [{ translateX: tx }, { translateY: ty }, { scale }] }]}>
      {emoji}
    </Animated.Text>
  );
}

export function LessonCompleteSequence({
  tier,
  starsEarned,
  newPiece,
  growthStage,
  growthGrew,
  messageAr,
  onDone,
}: {
  tier: BurstTier;
  starsEarned: number;
  newPiece?: HeroPiece | null;
  growthStage: number;
  growthGrew?: boolean;
  messageAr: string;
  onDone?: () => void;
}) {
  const scale = useTextScale();
  const [reduceMotion, setReduceMotion] = useState(false);
  const [step, setStep] = useState(0); // 0 burst, 1 jump, 2 piece, 3 growth, 4 proud
  const jump = useRef(new Animated.Value(0)).current;
  const pieceAnim = useRef(new Animated.Value(0)).current;
  const growAnim = useRef(new Animated.Value(0.4)).current;
  const doneRef = useRef(false);

  useEffect(() => {
    let alive = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((v) => {
      if (alive) setReduceMotion(v);
    });
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => {
      alive = false;
      sub.remove();
    };
  }, []);

  useEffect(() => {
    if (reduceMotion) {
      setStep(4);
      if (!doneRef.current) {
        doneRef.current = true;
        onDone?.();
      }
      return;
    }
    const timers: ReturnType<typeof setTimeout>[] = [];
    timers.push(setTimeout(() => setStep(1), 400));
    timers.push(
      setTimeout(() => {
        Animated.sequence([
          Animated.timing(jump, { toValue: -26, duration: 220, useNativeDriver: true }),
          Animated.timing(jump, { toValue: 0, duration: 280, useNativeDriver: true }),
        ]).start();
      }, 400),
    );
    timers.push(setTimeout(() => setStep(2), 900));
    timers.push(
      setTimeout(() => {
        Animated.timing(pieceAnim, { toValue: 1, duration: 550, useNativeDriver: true }).start();
      }, 900),
    );
    timers.push(setTimeout(() => setStep(3), 1500));
    timers.push(
      setTimeout(() => {
        Animated.spring(growAnim, { toValue: 1, friction: 5, useNativeDriver: true }).start();
      }, 1500),
    );
    timers.push(
      setTimeout(() => {
        setStep(4);
        if (!doneRef.current) {
          doneRef.current = true;
          onDone?.();
        }
      }, 2200),
    );
    return () => timers.forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reduceMotion]);

  const particles = TIER_PARTICLES[tier];
  const stage = WORLD_GROWTH_STAGES[Math.min(growthStage, WORLD_GROWTH_STAGES.length - 1)];
  const pieceTx = pieceAnim.interpolate({ inputRange: [0, 1], outputRange: [90, 0] });
  const pieceTy = pieceAnim.interpolate({ inputRange: [0, 0.6, 1], outputRange: [-70, -30, 0] });
  const pieceOpacity = pieceAnim.interpolate({ inputRange: [0, 0.2, 1], outputRange: [0, 1, 1] });

  return (
    <View style={s.wrap} accessibilityLabel={`احتفال إكمال الدرس: ${messageAr}`}>
      <View style={s.stageArea}>
        {!reduceMotion
          ? particles.map((p, i) => (
              <Particle key={`${p}-${i}`} emoji={p} index={i} total={particles.length} delay={i * 30} />
            ))
          : null}
        <Animated.View style={{ transform: [{ translateY: jump }] }}>
          <HeroMascotV2
            expression={step >= 4 ? 'proud' : 'celebrating'}
            size={170}
            bobEnabled={false}
            labelAr={step >= 4 ? 'البطل فخور بإنجازك' : 'البطل يحتفل بنجاحك'}
          />
        </Animated.View>
        {newPiece && step >= 2 ? (
          reduceMotion ? (
            <View style={s.pieceBadge}>
              <Text style={{ fontSize: 30 * scale }}>{newPiece.icon}</Text>
            </View>
          ) : (
            <Animated.View
              style={[
                s.pieceBadge,
                { opacity: pieceOpacity, transform: [{ translateX: pieceTx }, { translateY: pieceTy }] },
              ]}
            >
              <Text style={{ fontSize: 30 * scale }}>{newPiece.icon}</Text>
            </Animated.View>
          )
        ) : null}
      </View>

      <Text style={{ fontSize: 42 * scale, textAlign: 'center' }}>
        {tier === 'mastery' ? '🏆⭐🎉' : '🎉⭐🎉'}
      </Text>
      <Text
        style={{
          fontSize: 24 * scale,
          fontWeight: '900',
          color: v3.ink,
          textAlign: 'center',
          lineHeight: 34 * scale,
        }}
      >
        {messageAr}
      </Text>

      <View style={s.badgesRow}>
        <View style={[s.badge, { backgroundColor: v3.starBadgeBg, borderColor: v3.goldDeep }]}>
          <Text style={{ fontSize: 17 * scale, fontWeight: '900', color: v3.starBadgeInk }}>
            +{toEasternDigits(starsEarned)} نجوم ⭐
          </Text>
        </View>
        {newPiece && step >= 2 ? (
          <View style={[s.badge, { backgroundColor: v3.pieceGotBg, borderColor: v3.ar1 }]}>
            <Text style={{ fontSize: 17 * scale, fontWeight: '900', color: v3.pieceGotInk }}>
              قطعة جديدة: {newPiece.titleAr} {newPiece.icon}
            </Text>
          </View>
        ) : null}
        {step >= 3 ? (
          reduceMotion ? (
            <View style={[s.badge, { backgroundColor: v3.growthBg, borderColor: v3.sc1 }]}>
              <Text style={{ fontSize: 17 * scale, fontWeight: '900', color: v3.growthInk }}>
                {growthGrew ? 'عالمك نما!' : 'عالمك:'} {stage.titleAr} {stage.icon}
              </Text>
            </View>
          ) : (
            <Animated.View
              style={[s.badge, { backgroundColor: v3.growthBg, borderColor: v3.sc1, transform: [{ scale: growAnim }] }]}
            >
              <Text style={{ fontSize: 17 * scale, fontWeight: '900', color: v3.growthInk }}>
                {growthGrew ? 'عالمك نما!' : 'عالمك:'} {stage.titleAr} {stage.icon}
              </Text>
            </Animated.View>
          )
        ) : null}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { alignItems: 'center', gap: spacing.sm },
  stageArea: { alignItems: 'center', justifyContent: 'center', width: 260, height: 230 },
  particle: { position: 'absolute', fontSize: 24 },
  pieceBadge: {
    position: 'absolute',
    bottom: 6,
    insetInlineEnd: 18,
    backgroundColor: v3.pieceNextBg,
    borderWidth: 3,
    borderColor: v3.gold,
    borderRadius: 18,
    padding: 6,
  },
  badgesRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, justifyContent: 'center' },
  badge: {
    borderWidth: 2,
    borderRadius: radii.chip,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
  },
});
