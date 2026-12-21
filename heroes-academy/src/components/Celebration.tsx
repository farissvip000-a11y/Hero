// Celebration burst — Design v3 three tiers (motion-v3 §2): small =
// correct answer, medium = full lesson, large = skill mastery, so the
// child can tell «I answered» from «I mastered». Reduced-motion shows
// the hero statically with the same text (no particles, no spring).
import { useEffect, useMemo, useRef } from 'react';
import { Animated, Text, View, StyleSheet } from 'react-native';
import { useSettings, useSpeak } from './hooks';
import { HeroMascotV2 } from './recovery/HeroMascotV2';
import type { BurstTier } from './recovery/LessonCompleteSequence';

const TIER_PARTICLES: Record<BurstTier, string[]> = {
  answer: ['⭐', '✨', '🌟', '⭐', '✨', '💛', '⭐'],
  lesson: ['⭐', '🎉', '✨', '🎈', '🌟', '💛', '🎊', '⭐', '✨', '🎈', '🌟', '🎉', '⭐', '✨'],
  mastery: ['🏆', '⭐', '🎉', '✨', '🌟', '💛', '🎊', '⭐', '✨', '🎈', '🌟', '🎉', '⭐', '✨', '🏆', '⭐', '🎉', '🌟', '✨', '💛', '⭐'],
};

function Particle({ emoji, index, total, burstKey }: { emoji: string; index: number; total: number; burstKey: number }) {
  const anim = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    anim.setValue(0);
    Animated.timing(anim, { toValue: 1, duration: 900 + (index % 5) * 120, delay: index * 40, useNativeDriver: true }).start();
  }, [burstKey, anim, index]);
  const angle = (index / total) * Math.PI * 2;
  const dist = 46 + (index % 4) * 14;
  const tx = anim.interpolate({ inputRange: [0, 1], outputRange: [0, Math.cos(angle) * dist] });
  const ty = anim.interpolate({ inputRange: [0, 0.6, 1], outputRange: [0, Math.sin(angle) * dist - 14, Math.sin(angle) * dist + 26] });
  const opacity = anim.interpolate({ inputRange: [0, 0.15, 0.75, 1], outputRange: [0, 1, 1, 0] });
  const scale = anim.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0.4, 1.15, 0.8] });
  return (
    <Animated.Text style={[s.particle, { opacity, transform: [{ translateX: tx }, { translateY: ty }, { scale }] }]}>{emoji}</Animated.Text>
  );
}

export default function Celebration({
  show,
  intensity = 'small',
  streak = 0,
  tier,
}: {
  show: boolean;
  intensity?: 'small' | 'big';
  streak?: number;
  tier?: BurstTier;
}) {
  const { reduceMotion } = useSettings();
  const speak = useSpeak();
  const scale = useRef(new Animated.Value(0)).current;
  const burstCount = useRef(0);
  const resolvedTier: BurstTier = tier ?? (streak >= 5 ? 'mastery' : intensity === 'big' || streak >= 3 ? 'lesson' : 'answer');
  const big = resolvedTier !== 'answer';
  useEffect(() => {
    if (!show) { scale.setValue(0); return; }
    burstCount.current += 1;
    if (!reduceMotion) Animated.spring(scale, { toValue: 1, friction: 4, useNativeDriver: true }).start();
    if (big) speak.successFeedback();
  }, [show, big]); // eslint-disable-line react-hooks/exhaustive-deps
  const particles = useMemo(() => TIER_PARTICLES[resolvedTier], [resolvedTier]);
  if (!show) return null;
  if (reduceMotion) {
    return (
      <View style={s.wrap} accessibilityLabel="احتفال">
        <HeroMascotV2 expression={resolvedTier === 'mastery' ? 'proud' : big ? 'celebrating' : 'happy'} size={big ? 76 : 60} bobEnabled={false} />
        {streak >= 3 && <Text style={s.streakText}>🔥 سلسلة {streak} إجابات صحيحة!</Text>}
      </View>
    );
  }
  return (
    <View style={s.wrap} accessibilityLabel="احتفال">
      <View style={s.burst}>
        {particles.map((p, i) => <Particle key={`${p}-${i}`} emoji={p} index={i} total={particles.length} burstKey={burstCount.current} />)}
        <Animated.View style={{ transform: [{ scale }] }}>
          <HeroMascotV2 expression={resolvedTier === 'mastery' ? 'proud' : big ? 'celebrating' : 'happy'} size={big ? 84 : 64} bobEnabled={false} />
        </Animated.View>
      </View>
      {streak >= 3 && <Text style={s.streakText}>🔥 سلسلة {streak} إجابات صحيحة!</Text>}
    </View>
  );
}
const s = StyleSheet.create({
  wrap: { alignItems: 'center', paddingVertical: 6, minHeight: 64 },
  burst: { alignItems: 'center', justifyContent: 'center', width: 200, height: 120 },
  particle: { position: 'absolute', fontSize: 22 },
  streakText: { fontSize: 17, fontWeight: '800', color: '#13294B', textAlign: 'center' },
});
