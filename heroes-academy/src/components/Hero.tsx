// Hero (legacy screens) — Design v3 art via HeroMascotV2. Mood mapping:
// welcome/idle/happy → happy, celebrate → celebrating, encourage →
// encouraging, rest → thinking, proud → proud (v3 «فخور»).
import { Pressable, Text, StyleSheet } from 'react-native';
import { useSettings, loadSpeak, logSpeakFailure } from './hooks';
import { HeroMascotV2, type HeroExpression } from './recovery/HeroMascotV2';

export type HeroMood = 'welcome' | 'idle' | 'happy' | 'encourage' | 'celebrate' | 'rest' | 'proud';
const LINES: Record<HeroMood, string> = {
  welcome: 'أهلاً بك يا بطل!',
  idle: 'أنا معك يا بطل، هيا نلعب ونتعلم!',
  happy: 'أحسنت! إجابة رائعة!',
  encourage: 'أنت قريب جدًا، حاول مرة أخرى',
  celebrate: 'رائع! أنجزت مهمة جديدة',
  rest: 'استرح قليلًا يا بطل، عقلك يتذكر أفضل',
  proud: 'أنا فخور بك يا بطل!',
};
const MOOD_TO_EXPRESSION: Record<HeroMood, HeroExpression> = {
  welcome: 'happy',
  idle: 'happy',
  happy: 'happy',
  encourage: 'encouraging',
  celebrate: 'celebrating',
  rest: 'thinking',
  proud: 'proud',
};

export default function Hero({ mood = 'welcome', size = 72, showLine = true }: { mood?: HeroMood; size?: number; showLine?: boolean }) {
  const { textScale } = useSettings();
  return (
    <Pressable style={s.wrap} onPress={() => { void loadSpeak().then((m) => m.speakArabic(LINES[mood])).catch((e) => logSpeakFailure(`hero line failed: ${e instanceof Error ? e.message : String(e)}`)); }} accessibilityLabel={`البطل يقول: ${LINES[mood]}`} accessibilityRole="button" accessibilityHint="اضغط لسماع البطل">
      <HeroMascotV2 expression={MOOD_TO_EXPRESSION[mood]} size={size} labelAr={`البطل: ${LINES[mood]}`} />
      {showLine && <Text style={{ fontSize: 16 * textScale, fontWeight: '700', color: '#13294B', textAlign: 'center' }}>{LINES[mood]}</Text>}
    </Pressable>
  );
}
const s = StyleSheet.create({ wrap: { alignItems: 'center', gap: 4 } });
