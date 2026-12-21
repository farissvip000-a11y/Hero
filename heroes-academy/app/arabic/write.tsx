import { useRef, useState } from 'react';
import { View, Text, StyleSheet, PanResponder } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useLocalSearchParams } from 'expo-router';
import { content } from '../../src/content';
import { colors, radii, spacing } from '../../src/theme/colors';
import { ScreenHeader, PrimaryButton } from '../../src/components/ui';
import { useTextScale, useSpeak } from '../../src/components/hooks';
import { recordAttempt, computeReward, grantReward } from '../../src/components/engineAdapter';
import Celebration from '../../src/components/Celebration';

export default function WriteLetter() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const letter = content.arabicLetters.find((l) => l.id === id) ?? content.arabicLetters[0];
  const scale = useTextScale();
  const speak = useSpeak();
  const [paths, setPaths] = useState<string[]>([]);
  const [done, setDone] = useState(false);
  const current = useRef('');
  const pan = useRef(PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onPanResponderGrant: (e) => { current.current = `M${e.nativeEvent.locationX},${e.nativeEvent.locationY}`; },
    onPanResponderMove: (e) => { current.current += ` L${e.nativeEvent.locationX},${e.nativeEvent.locationY}`; setPaths((p) => [...p.slice(0, -0), current.current].slice(-20)); },
    onPanResponderRelease: () => { setPaths((p) => [...p, current.current]); },
  })).current;
  async function finish() {
    if (done) return;
    setDone(true);
    await recordAttempt('ar-writing', true, { independent: false, hintLevel: 0 });
    await recordAttempt(letter.id, true, { independent: false, hintLevel: 0 });
    const r = computeReward({ base: 10, independent: false, hintLevel: 0 });
    await grantReward(r);
    speak.successFeedback();
  }
  return (
    <View style={s.wrap}>
      <ScreenHeader title={`✍️ اكتب حرف ${letter.name}`} instructionAr={`تتبّع حرف ${letter.name} بإصبعك فوق الحرف الرمادي، من اليمين إلى اليسار`} />
      <View style={s.board} {...pan.panHandlers} accessibilityLabel={`لوحة كتابة حرف ${letter.name}`}>
        <Text style={s.ghost}>{letter.letter}</Text>
        <Svg width="100%" height="100%">{paths.map((d, i) => <Path key={i} d={d} stroke={colors.violet} strokeWidth={6} fill="none" strokeLinecap="round" />)}</Svg>
      </View>
      <Celebration show={done} />
      {done && <Text style={{ fontSize: 17 * scale, fontWeight: '800', color: colors.success }}>🎉 كتابة جميلة يا بطل!</Text>}
      <View style={s.row}>
        <PrimaryButton label="امسح" color={colors.orange} onPress={() => { setPaths([]); setDone(false); }} />
        <PrimaryButton label="انتهيت 🎉" color={colors.green} onPress={finish} />
      </View>
    </View>
  );
}
const s = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: colors.bg, padding: spacing.lg, gap: spacing.md, alignItems: 'center' },
  board: { width: '100%', height: 320, backgroundColor: colors.card, borderRadius: radii.card, overflow: 'hidden' },
  ghost: { position: 'absolute', fontSize: 220, color: '#E2E8F0', alignSelf: 'center', top: 30, fontWeight: '900' },
  row: { flexDirection: 'row', gap: spacing.sm },
});
