import { useRef, useState } from 'react';
import { View, Text, Pressable, StyleSheet, PanResponder } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useLocalSearchParams } from 'expo-router';
import { content } from '../../src/content';
import { recordAttempt, addXp } from '../../src/storage/progress';
import { colors, radii, spacing } from '../../src/theme/colors';
export default function WriteLetter() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const letter = content.arabicLetters.find((l) => l.id === id) ?? content.arabicLetters[0];
  const [paths, setPaths] = useState<string[]>([]); const current = useRef('');
  const pan = useRef(PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onPanResponderGrant: (e) => { current.current = `M${e.nativeEvent.locationX},${e.nativeEvent.locationY}`; },
    onPanResponderMove: (e) => { current.current += ` L${e.nativeEvent.locationX},${e.nativeEvent.locationY}`; setPaths((p) => [...p.slice(0, -0), current.current].slice(-20)); },
    onPanResponderRelease: () => { setPaths((p) => [...p, current.current]); },
  })).current;
  async function finish() { await recordAttempt(letter.id, true); await addXp(10); }
  return (
    <View style={s.wrap}>
      <Text style={s.title}>✍️ اكتب حرف {letter.name}</Text>
      <View style={s.board} {...pan.panHandlers}>
        <Text style={s.ghost}>{letter.letter}</Text>
        <Svg width="100%" height="100%">{paths.map((d, i) => <Path key={i} d={d} stroke={colors.violet} strokeWidth={6} fill="none" strokeLinecap="round" />)}</Svg>
      </View>
      <View style={s.row}>
        <Pressable style={s.btn} onPress={() => setPaths([])}><Text style={s.btnText}>امسح</Text></Pressable>
        <Pressable style={[s.btn, s.done]} onPress={finish}><Text style={s.btnText}>انتهيت 🎉</Text></Pressable>
      </View>
    </View>
  );
}
const s = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: colors.bg, padding: spacing.lg, gap: spacing.md, alignItems: 'center' },
  title: { fontSize: 25, fontWeight: '800', color: colors.text },
  board: { width: '100%', height: 320, backgroundColor: colors.card, borderRadius: radii.card, overflow: 'hidden' },
  ghost: { position: 'absolute', fontSize: 220, color: '#E2E8F0', alignSelf: 'center', top: 30, fontWeight: '900' },
  row: { flexDirection: 'row', gap: spacing.sm },
  btn: { backgroundColor: colors.orange, borderRadius: radii.button, paddingVertical: 12, paddingHorizontal: 26 },
  done: { backgroundColor: colors.green },
  btnText: { color: '#fff', fontSize: 17, fontWeight: '700' },
});
