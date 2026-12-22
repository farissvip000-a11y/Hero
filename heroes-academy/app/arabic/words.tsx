import { useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import { content } from '../../src/content';
import { colors, spacing } from '../../src/theme/colors';
import { ScreenHeader, ChoiceButton, HintBox, PrimaryButton, Card } from '../../src/components/ui';
import { useTextScale, useSpeak } from '../../src/components/hooks';
import { recordAttempt, computeReward, grantReward } from '../../src/components/engineAdapter';
import { useHeavyContent } from '../../src/components/useHeavy';
import Celebration from '../../src/components/Celebration';

export default function Words() {
  const scale = useTextScale();
  const speak = useSpeak();
  const [level, setLevel] = useState(1);
  const [i, setI] = useState(0);
  const [built, setBuilt] = useState<string[]>([]);
  const [done, setDone] = useState(false);
  const [hintLevel, setHintLevel] = useState(0);
  const heavy = useHeavyContent();
  const words = useMemo(() => (heavy?.getArabicWords() ?? []).filter((w) => w.level === level), [level, heavy]);
  const word = words[i % Math.max(words.length, 1)];
  const extras = word ? (heavy?.wordExtras(word) ?? { meaningAr: '', exampleAr: '', syllables: [] as string[], phoneticLevel: level }) : { meaningAr: '', exampleAr: '', syllables: [] as string[], phoneticLevel: level };
  const shuffled = useMemo(() => (word ? [...word.letters].sort((a, b) => ((a.charCodeAt(0) + i) % 5) - ((b.charCodeAt(0) + i) % 5)) : []), [word, i]);
  async function tap(ch: string) {
    if (!word || done) return;
    const next = [...built, ch]; setBuilt(next);
    if (next.length === word.letters.length) {
      const correct = next.join('') === word.word; setDone(true);
      await recordAttempt(level <= 2 ? 'ar-words-easy' : 'ar-words-medium', correct, { independent: hintLevel === 0, hintLevel, errorType: !correct ? 'order' : undefined });
      if (correct) { const r = computeReward({ base: 10, independent: hintLevel === 0, hintLevel }); await grantReward(r); speak.successFeedback(); }
      else speak.gentleFeedback();
    }
  }
  if (!word) return (<View style={s.wrap}><ScreenHeader title="🧩 كلماتي" /><Text style={{ fontSize: 16 * scale, color: colors.text }}>لا توجد كلمات في هذا المستوى</Text></View>);
  return (
    <ScrollView contentContainerStyle={s.wrap}>
      <ScreenHeader title="🧩 كلماتي" instructionAr="اسمع الكلمة ثم ركّب حروفها بالترتيب الصحيح" />
      <View style={s.row}>{[1, 2, 3, 4].map((l) => (
        <ChoiceButton key={l} label={`مستوى ${l}`} state={level === l ? 'selected' : 'idle'} onPress={() => { setLevel(l); setI(0); setBuilt([]); setDone(false); setHintLevel(0); }} />))}
      </View>
      <Card>
        <Text style={{ fontSize: 64, textAlign: 'center' }}>{word.emoji}</Text>
        {extras.meaningAr ? <Text style={{ fontSize: 16 * scale, color: colors.muted, textAlign: 'center' }}>المعنى: {extras.meaningAr}</Text> : null}
        {extras.exampleAr ? <Text style={{ fontSize: 16 * scale, color: colors.text, textAlign: 'center' }}>مثال: {extras.exampleAr}</Text> : null}
        <Text style={{ fontSize: 15 * scale, color: colors.muted, textAlign: 'center' }}>المقاطع: {extras.syllables.join(' - ')}</Text>
        <PrimaryButton label="🔊 اسمع الكلمة" color={colors.sky} onPress={() => speak.speakArabic(word.word)} />
        <Text style={{ fontSize: 34 * scale, fontWeight: '800', color: colors.violet, textAlign: 'center' }}>{built.join('') || '…'}</Text>
        <View style={s.row}>{shuffled.map((ch, idx) => (
          <ChoiceButton key={`${ch}-${idx}`} label={ch} big onPress={() => tap(ch)} />))}
        </View>
        <HintBox resetKey={`${word.id}-${i}`} ctx={{ answer: word.word, skillId: 'ar-words-easy', exampleAr: `المقاطع: ${extras.syllables.join(' - ')}` }} onHintLevelChange={setHintLevel} />
        {done && <><Celebration show={built.join('') === word.word} /><Text style={{ fontSize: 18 * scale, fontWeight: '800', color: colors.text, textAlign: 'center' }}>{built.join('') === word.word ? '🎉 كوّنت الكلمة!' : `💪 الكلمة هي: ${word.word} — جرّب كلمة جديدة`}</Text></>}
        <PrimaryButton label="كلمة جديدة" color={colors.green} onPress={() => { setI(i + 1); setBuilt([]); setDone(false); setHintLevel(0); }} />
      </Card>
    </ScrollView>
  );
}
const s = StyleSheet.create({
  wrap: { padding: spacing.lg, gap: spacing.md, backgroundColor: colors.bg, flexGrow: 1 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, justifyContent: 'center' },
});
