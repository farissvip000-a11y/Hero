import { useMemo, useState } from 'react';
import { View, Text, TextInput, StyleSheet, ScrollView } from 'react-native';
import { colors, radii, spacing, MIN_TOUCH } from '../../src/theme/colors';
import { ScreenHeader, PrimaryButton, Card, ChoiceButton } from '../../src/components/ui';
import { useTextScale, useSpeak } from '../../src/components/hooks';
import { recordAttempt, checkDictation, computeReward, grantReward, MATH_ERROR_LABELS_AR, splitSyllables, type DictationError } from '../../src/components/engineAdapter';
import { useHeavyContent } from '../../src/components/useHeavy';
import { content } from '../../src/content';
import Celebration from '../../src/components/Celebration';

export default function Dictation() {
  const scale = useTextScale();
  const speak = useSpeak();
  const heavy = useHeavyContent();
  const levels = useMemo(() => heavy?.getDictationLevels() ?? [], [heavy]);
  const [level, setLevel] = useState(1);
  const [i, setI] = useState(0);
  const [mode, setMode] = useState<'type' | 'build'>('build');
  const [input, setInput] = useState('');
  const [built, setBuilt] = useState<string[]>([]);
  const [result, setResult] = useState<{ correct: boolean; errors: DictationError[] } | null>(null);
  const [attempts, setAttempts] = useState(0);
  const items = levels.find((l) => l.level === level)?.items ?? levels[0]?.items ?? [];
  const item = items[i % Math.max(items.length, 1)];
  const lettersPool = useMemo(() => {
    if (!item) return [];
    const target = [...item.word];
    const extras = content.arabicLetters.map((l) => l.letter).filter((ch) => !target.includes(ch)).slice(i % 5, (i % 5) + 3);
    return [...target, ...extras].sort((a, b) => ((a.charCodeAt(0) + i) % 7) - ((b.charCodeAt(0) + i) % 7));
  }, [item, i]);

  async function check(value: string) {
    if (!item || result?.correct) return;
    const res = checkDictation(item.word, value);
    setResult(res);
    const n = attempts + 1; setAttempts(n);
    await recordAttempt('ar-dictation', res.correct, { independent: n === 1, hintLevel: n > 1 ? 1 : 0, errorType: res.errors[0]?.type });
    if (res.correct) {
      const r = computeReward({ base: 15, independent: n === 1, hintLevel: n > 1 ? 1 : 0 });
      await grantReward(r);
      speak.successFeedback();
    } else speak.gentleFeedback();
  }
  function next() { setI(i + 1); setInput(''); setBuilt([]); setResult(null); setAttempts(0); }
  if (!item) return (<View style={s.wrap}><ScreenHeader title="✍️ الإملاء" /><Text style={{ fontSize: 17 * scale, color: colors.text }}>لا توجد كلمات في هذا المستوى بعد</Text></View>);
  return (
    <ScrollView contentContainerStyle={s.wrap}>
      <ScreenHeader title="✍️ الإملاء" instructionAr="اسمع الكلمة جيدًا، ثم اكتبها أو ركّب حروفها. يمكنك سماعها مرة أخرى" />
      <View style={s.row}>
        {levels.map((l) => (
          <ChoiceButton key={l.level} label={`مستوى ${l.level}`} state={level === l.level ? 'selected' : 'idle'} onPress={() => { setLevel(l.level); setI(0); setResult(null); setBuilt([]); setInput(''); setAttempts(0); }} />
        ))}
      </View>
      <Card>
        <Text style={{ fontSize: 15 * scale, color: colors.muted }}>الكلمة {i + 1} من {items.length} — المحاولة {attempts + 1}</Text>
        <PrimaryButton label="🔊 اسمع الكلمة" color={colors.sky} onPress={() => speak.speakArabic(item.audioText)} />
        <Text style={{ fontSize: 15 * scale, color: colors.muted, textAlign: 'center' }}>تلميح: {item.hintAr}</Text>
        <View style={s.row}>
          <ChoiceButton label="تركيب الحروف" state={mode === 'build' ? 'selected' : 'idle'} onPress={() => setMode('build')} />
          <ChoiceButton label="كتابة بالكيبورد" state={mode === 'type' ? 'selected' : 'idle'} onPress={() => setMode('type')} />
        </View>
        {mode === 'build' ? (
          <>
            <Text style={{ fontSize: 32 * scale, fontWeight: '800', color: colors.violet, textAlign: 'center' }}>{built.join('') || '…'}</Text>
            <View style={s.row}>
              {lettersPool.map((ch, idx) => (
                <ChoiceButton key={`${ch}-${idx}`} label={ch} big onPress={() => setBuilt([...built, ch])} />
              ))}
            </View>
            <View style={s.row}>
              <PrimaryButton label="امسح حرفًا" color={colors.orange} onPress={() => setBuilt(built.slice(0, -1))} />
              <PrimaryButton label="تحقق من الإملاء" color={colors.green} onPress={() => check(built.join(''))} />
            </View>
          </>
        ) : (
          <>
            <TextInput accessibilityLabel="اكتب الكلمة التي سمعتها" style={[s.input, { fontSize: 24 * scale }]} value={input} onChangeText={setInput} placeholder="اكتب الكلمة هنا" />
            <PrimaryButton label="تحقق من الإملاء" color={colors.green} onPress={() => check(input)} />
          </>
        )}
        {result && (
          <>
            <Celebration show={result.correct} />
            {result.correct ? (
              <Text style={{ fontSize: 18 * scale, fontWeight: '800', color: colors.success, textAlign: 'center' }}>🎉 إملاء صحيح! الكلمة: {item.word} ({splitSyllables(item.word).join(' - ')})</Text>
            ) : (
              <View style={{ gap: 6 }}>
                <Text style={{ fontSize: 17 * scale, fontWeight: '800', color: colors.text }}>محاولة جميلة! لننظر معًا:</Text>
                {result.errors.map((e, idx) => (
                  <Text key={idx} style={{ fontSize: 16 * scale, color: colors.text }}>
                    • {MATH_ERROR_LABELS_AR[e.type] ?? e.type}{e.expected ? ` — الصحيح: «${e.expected}»` : ''}{e.got ? ` وكتبت: «${e.got}»` : ''}
                  </Text>
                ))}
                <Text style={{ fontSize: 16 * scale, color: colors.muted }}>الكلمة الصحيحة: {item.word} — جرّب مرة أخرى</Text>
              </View>
            )}
            <PrimaryButton label={result.correct ? 'كلمة جديدة' : 'حاول مرة أخرى'} onPress={() => (result.correct ? next() : (setResult(null), setBuilt([]), setInput('')))} />
            {!result.correct && <PrimaryButton label="كلمة أخرى" color={colors.orange} onPress={next} />}
          </>
        )}
      </Card>
    </ScrollView>
  );
}
const s = StyleSheet.create({
  wrap: { padding: spacing.lg, gap: spacing.md, backgroundColor: colors.bg, flexGrow: 1 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, justifyContent: 'center' },
  input: { backgroundColor: colors.surfaceAlt, borderRadius: radii.button, padding: 14, textAlign: 'right', minHeight: MIN_TOUCH, color: colors.text },
});
