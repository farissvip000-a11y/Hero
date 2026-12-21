import { Pressable, Text, StyleSheet } from 'react-native';
import { useSettings, loadSpeak, logSpeakFailure } from './hooks';
import Mascot, { type HeroArtState } from './art/HeroMascot';

export { default as HeroMascot } from './art/HeroMascot';
export type { HeroArtState } from './art/HeroMascot';

export type HeroMood = 'welcome' | 'idle' | 'happy' | 'encourage' | 'celebrate' | 'rest';
const LINES: Record<HeroMood, string> = {
  welcome: 'أهلاً بك يا بطل!',
  idle: 'أنا معك يا بطل، هيا نلعب ونتعلم!',
  happy: 'أحسنت! إجابة رائعة!',
  encourage: 'أنت قريب جدًا، حاول مرة أخرى',
  celebrate: 'رائع! أنجزت مهمة جديدة',
  rest: 'استرح قليلًا يا بطل، عقلك يتذكر أفضل',
};
const MOOD_TO_STATE: Record<HeroMood, HeroArtState> = {
  welcome: 'idle',
  idle: 'idle',
  happy: 'happy',
  encourage: 'encourage',
  celebrate: 'celebrate',
  rest: 'rest',
};

export default function Hero({ mood = 'welcome', size = 72, showLine = true }: { mood?: HeroMood; size?: number; showLine?: boolean }) {
  const { reduceMotion, textScale } = useSettings();
  return (
    <Pressable style={s.wrap} onPress={() => { void loadSpeak().then((m) => m.speakArabic(LINES[mood])).catch((e) => logSpeakFailure(`hero line failed: ${e instanceof Error ? e.message : String(e)}`)); }} accessibilityLabel={`البطل يقول: ${LINES[mood]}`} accessibilityRole="button" accessibilityHint="اضغط لسماع البطل">
      <Mascot state={MOOD_TO_STATE[mood]} size={size} reduceMotion={reduceMotion} accessibilityLabel={`البطل: ${LINES[mood]}`} />
      {showLine && <Text style={{ fontSize: 16 * textScale, fontWeight: '700', color: '#1E293B', textAlign: 'center' }}>{LINES[mood]}</Text>}
    </Pressable>
  );
}
const s = StyleSheet.create({ wrap: { alignItems: 'center', gap: 4 } });
