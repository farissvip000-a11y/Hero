import { useEffect, useRef } from 'react';
import { Animated, Text, View, StyleSheet } from 'react-native';
export type HeroMood = 'welcome' | 'encourage' | 'celebrate';
const FACES: Record<HeroMood, string> = { welcome: '🦸', encourage: '💪', celebrate: '🎉' };
const LINES: Record<HeroMood, string> = { welcome: 'أهلاً بك يا بطل!', encourage: 'أنت قريب جدًا، حاول مرة أخرى', celebrate: 'رائع! أنجزت مهمة جديدة' };
export default function Hero({ mood = 'welcome', size = 72 }: { mood?: HeroMood; size?: number }) {
  const bounce = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(bounce, { toValue: -8, duration: 600, useNativeDriver: true }),
      Animated.timing(bounce, { toValue: 0, duration: 600, useNativeDriver: true }),
    ]));
    loop.start(); return () => loop.stop();
  }, [bounce]);
  return (
    <View style={s.wrap}>
      <Animated.Text style={{ fontSize: size, transform: [{ translateY: bounce }] }}>{FACES[mood]}</Animated.Text>
      <Text style={s.line}>{LINES[mood]}</Text>
    </View>
  );
}
const s = StyleSheet.create({ wrap: { alignItems: 'center', gap: 4 }, line: { fontSize: 16, fontWeight: '700', color: '#1E293B' } });
