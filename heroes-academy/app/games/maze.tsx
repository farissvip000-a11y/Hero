import { useMemo, useState } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { content } from '../../src/content';
import { recordAttempt, addXp } from '../../src/storage/progress';
import { colors, radii, spacing } from '../../src/theme/colors';
export default function Maze() {
  const [step, setStep] = useState(0); const [picked, setPicked] = useState<string | null>(null);
  const gates = useMemo(() => content.mathExercises.slice(0, 5), []);
  const gate = gates[step];
  async function answer(v: string) {
    if (!gate || picked) return; setPicked(v);
    const ok = v === String(gate.answer);
    await recordAttempt(gate.skill, ok); if (ok) await addXp(10);
  }
  if (!gate) return (<View style={s.wrap}><Text style={s.title}>🏆 وصلت نهاية المتاهة!</Text><Pressable style={s.next} onPress={() => { setStep(0); setPicked(null); }}><Text style={s.nextText}>العب مرة أخرى</Text></Pressable></View>);
  return (
    <View style={s.wrap}>
      <Text style={s.title}>🌀 متاهة الأبطال</Text>
      <Text style={s.path}>{'🧱'.repeat(step)}🦸{'⬜'.repeat(5 - step)}🏁</Text>
      <Text style={s.q}>بوابة {step + 1}: {gate.prompt}</Text>
      <View style={s.row}>{gate.options.map((o) => (
        <Pressable key={o} onPress={() => answer(String(o))} style={[s.choice, picked === String(o) && (String(o) === String(gate.answer) ? s.good : s.bad)]}><Text style={s.choiceText}>{o}</Text></Pressable>))}
      </View>
      {picked && <><Text style={s.fb}>{picked === String(gate.answer) ? '🎉 فتحت البوابة!' : '💪 البوابة مغلقة، جرّب بابًا آخر'}</Text>
      <Pressable style={s.next} onPress={() => { if (picked === String(gate.answer)) setStep(step + 1); setPicked(null); }}><Text style={s.nextText}>{picked === String(gate.answer) ? 'تقدّم' : 'حاول مجددًا'}</Text></Pressable></>}
    </View>
  );
}
const s = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: colors.bg, padding: spacing.lg, gap: spacing.md, alignItems: 'center' },
  title: { fontSize: 27, fontWeight: '800', color: colors.text },
  path: { fontSize: 26 },
  q: { fontSize: 24, fontWeight: '800', color: colors.text },
  row: { flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap', justifyContent: 'center' },
  choice: { backgroundColor: colors.card, borderRadius: radii.card, paddingVertical: 14, paddingHorizontal: 22 },
  good: { backgroundColor: '#BBF7D0' }, bad: { backgroundColor: '#FDE68A' },
  choiceText: { fontSize: 24, fontWeight: '800', color: colors.text },
  fb: { fontSize: 18, fontWeight: '700', color: colors.text },
  next: { backgroundColor: colors.violet, borderRadius: radii.button, paddingVertical: 12, paddingHorizontal: 28 },
  nextText: { color: '#fff', fontSize: 17, fontWeight: '700' },
});
