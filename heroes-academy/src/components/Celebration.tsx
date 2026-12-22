import { useEffect, useMemo, useRef } from 'react';
import { Animated, Text, View, StyleSheet } from 'react-native';
import { useSettings, useSpeak } from './hooks';
import HeroMascot from './art/HeroMascot';

const PARTICLES = ['⭐', '🎉', '✨', '🎈', '🌟', '💛', '🎊', '⭐', '✨', '🎈', '🌟', '🎉', '⭐', '✨'];

function Particle({ emoji, index, burstKey }: { emoji: string; index: number; burstKey: number }) {
  const anim = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    anim.setValue(0);
    Animated.timing(anim, { toValue: 1, duration: 900 + (index % 5) * 120, delay: index * 40, useNativeDriver: true }).start();
  }, [burstKey, anim, index]);
  const angle = (index / PARTICLES.length) * Math.PI * 2;
  const dist = 46 + (index % 4) * 14;
  const tx = anim.interpolate({ inputRange: [0, 1], outputRange: [0, Math.cos(angle) * dist] });
  const ty = anim.interpolate({ inputRange: [0, 0.6, 1], outputRange: [0, Math.sin(angle) * dist - 14, Math.sin(angle) * dist + 26] });
  const opacity = anim.interpolate({ inputRange: [0, 0.15, 0.75, 1], outputRange: [0, 1, 1, 0] });
  const scale = anim.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0.4, 1.15, 0.8] });
  return (
    <Animated.Text style={[s.particle, { opacity, transform: [{ translateX: tx }, { translateY: ty }, { scale }] }]}>{emoji}</Animated.Text>
  );
}

export default function Celebration({ show, intensity = 'small', streak = 0 }: { show: boolean; intensity?: 'small' | 'big'; streak?: number }) {
  const { reduceMotion } = useSettings();
  const speak = useSpeak();
  const scale = useRef(new Animated.Value(0)).current;
  const burstCount = useRef(0);
  const big = intensity === 'big' || streak >= 3;
  useEffect(() => {
    if (!show) { scale.setValue(0); return; }
    burstCount.current += 1;
    if (!reduceMotion) Animated.spring(scale, { toValue: 1, friction: 4, useNativeDriver: true }).start();
    if (big) speak.successFeedback();
  }, [show, big]); // eslint-disable-line react-hooks/exhaustive-deps
  const particles = useMemo(() => (big ? PARTICLES : PARTICLES.slice(0, 7)), [big]);
  if (!show) return null;
  if (reduceMotion) {
    return (
      <View style={s.wrap} accessibilityLabel="احتفال">
        <HeroMascot state={big ? 'celebrate' : 'happy'} size={big ? 76 : 60} reduceMotion />
        {streak >= 3 && <Text style={s.streakText}>🔥 سلسلة {streak} إجابات صحيحة!</Text>}
      </View>
    );
  }
  return (
    <View style={s.wrap} accessibilityLabel="احتفال">
      <View style={s.burst}>
        {particles.map((p, i) => <Particle key={`${p}-${i}`} emoji={p} index={i} burstKey={burstCount.current} />)}
        <Animated.View style={{ transform: [{ scale }] }}>
          <HeroMascot state={big ? 'celebrate' : 'happy'} size={big ? 84 : 64} />
        </Animated.View>
      </View>
      {streak >= 3 && <Text style={s.streakText}>🔥 سلسلة {streak} إجابات صحيحة!</Text>}
    </View>
  );
}
const s = StyleSheet.create({
  wrap: { alignItems: 'center', paddingVertical: 6, minHeight: 64 },
  burst: { alignItems: 'center', justifyContent: 'center', width: 180, height: 112 },
  particle: { position: 'absolute', fontSize: 22 },
  streakText: { fontSize: 17, fontWeight: '800', color: '#1E293B', textAlign: 'center' },
});
