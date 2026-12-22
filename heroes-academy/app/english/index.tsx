import { useState } from 'react';
import { View, Text, Pressable, StyleSheet, ScrollView } from 'react-native';
import { router } from 'expo-router';
import { content } from '../../src/content';
import { colors, radii, spacing, MIN_TOUCH, WORLD_THEMES } from '../../src/theme/colors';
import { ScreenHeader, ChoiceButton, PrimaryButton, Card } from '../../src/components/ui';
import { useTextScale, useSpeak } from '../../src/components/hooks';
import { recordAttempt, computeReward, grantReward } from '../../src/components/engineAdapter';
import Celebration from '../../src/components/Celebration';
import { useHeavyContent } from '../../src/components/useHeavy';

export default function EnglishWorld() {
  const heavy = useHeavyContent();
  const englishTopics = heavy?.getEnglishTopics() ?? [];
  const scale = useTextScale();
  const speak = useSpeak();
  const [topic, setTopic] = useState<string | null>(null);
  const [quizFor, setQuizFor] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const letter = content.englishLetters.find((l) => l.id === quizFor);
  async function answer(v: string) {
    if (!letter || picked) return;
    setPicked(v);
    const ok = v === letter.word;
    await recordAttempt('en-letter-names', ok, { independent: true, hintLevel: 0 });
    if (ok) { const r = computeReward({ base: 10, independent: true, hintLevel: 0 }); await grantReward(r); }
  }
  if (letter) {
    const raw = letter as unknown as Record<string, unknown>;
    const options = [letter, ...content.englishLetters.filter((l) => l.id !== letter.id).slice(0, 3)];
    return (
      <ScrollView contentContainerStyle={s.wrap}>
        <ScreenHeader title={`Letter ${letter.upper}`} instructionAr="اسمع الحرف وكرر، ثم اختر الكلمة التي تبدأ به" onBack={() => { setQuizFor(null); setPicked(null); }} />
        <Text style={{ fontSize: 84 * scale, fontWeight: '900', color: colors.sky, textAlign: 'center' }}>{letter.upper}{letter.lower}</Text>
        <Text style={{ fontSize: 26 * scale, fontWeight: '700', color: colors.text, textAlign: 'center' }}>{letter.emoji} {letter.word}</Text>
        <Text style={{ fontSize: 15 * scale, color: colors.muted, textAlign: 'center' }}>{(raw.sentence as string) ?? ''} — sound: {(raw.phonics as string) ?? letter.sound ?? ''}</Text>
        <PrimaryButton label="🔊 Listen and repeat" color={colors.sky} onPress={() => speak.speakEnglish(`${letter.upper}. ${letter.word}. ${(raw.sentence as string) ?? ''}`)} />
        <Text style={{ fontSize: 19 * scale, fontWeight: '800', color: colors.text }}>Which word starts with {letter.upper}?</Text>
        <View style={s.row}>{options.map((o) => (
          <ChoiceButton key={o.id} label={o.word} state={picked === o.word ? (o.word === letter.word ? 'correct' : 'wrong') : picked && o.word === letter.word ? 'correct' : 'idle'} onPress={() => answer(o.word)} />))}
        </View>
        {picked && <><Celebration show={picked === letter.word} /><Text style={{ fontSize: 17 * scale, fontWeight: '800', color: colors.text, textAlign: 'center' }}>{picked === letter.word ? '🎉 Great job!' : '💪 Try again — you can do it'}</Text></>}
      </ScrollView>
    );
  }
  const currentTopic = englishTopics.find((t) => t.id === topic);
  return (
    <ScrollView contentContainerStyle={s.wrap}>
      <ScreenHeader title="🌍 English Adventure" instructionAr="اختر حرفًا أو نشاطًا وابدأ" theme={WORLD_THEMES.english} />
      <View style={s.row}>
        <ChoiceButton label="🔊 Phonics الصوتيات" onPress={() => router.push('/english/phonics' as never)} />
        <ChoiceButton label="📖 Reading القراءة" onPress={() => router.push('/english/reading' as never)} />
        <ChoiceButton label="💬 Dialogues الحوارات" onPress={() => router.push('/english/dialogues' as never)} />
        <ChoiceButton label="✍️ Writing الكتابة" onPress={() => router.push('/english/writing' as never)} />
      </View>
      <View style={s.row}>
        <ChoiceButton label="Letters A-Z" state={!topic ? 'selected' : 'idle'} onPress={() => setTopic(null)} />
        {englishTopics.map((t) => (
          <ChoiceButton key={t.id} label={t.title} state={topic === t.id ? 'selected' : 'idle'} onPress={() => setTopic(t.id)} />))}
      </View>
      {currentTopic ? (
        <View style={s.row}>{currentTopic.items.map((it) => {
          const ex = (it as unknown as Record<string, unknown>).example as string | undefined;
          return (
            <Pressable key={it.word} accessibilityLabel={`${it.word} تعني ${it.arabic}`} accessibilityRole="button" style={s.cell} onPress={() => speak.speakEnglish(ex ?? it.word)}>
              <Text style={{ fontSize: 17 * scale, color: colors.text }}>{it.emoji} {it.word}</Text>
              <Text style={{ fontSize: 14 * scale, color: colors.muted }}>{it.arabic}</Text>
              {ex ? <Text style={{ fontSize: 13 * scale, color: colors.muted }}>{ex}</Text> : null}
            </Pressable>);
        })}
        </View>
      ) : (
        <View style={s.row}>{content.englishLetters.map((item) => (
          <Pressable key={item.id} accessibilityLabel={`Letter ${item.upper}`} accessibilityRole="button" style={s.cell} onPress={() => setQuizFor(item.id)}>
            <Text style={{ fontSize: 25 * scale, fontWeight: '800', color: colors.sky }}>{item.upper}{item.lower}</Text>
            <Text style={{ fontSize: 14 * scale, color: colors.text }}>{item.emoji} {item.word}</Text>
          </Pressable>))}
        </View>)}
      <Card>
        <Text style={{ fontSize: 15 * scale, color: colors.muted }}>نصيحة: اسمع الكلمة، كررها بصوتك، ثم اقرأها بنفسك دون صوت لتثبت في ذاكرتك.</Text>
      </Card>
    </ScrollView>
  );
}
const s = StyleSheet.create({
  wrap: { padding: spacing.lg, gap: spacing.md, backgroundColor: colors.bg, flexGrow: 1, alignItems: 'center' },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, justifyContent: 'center' },
  cell: { backgroundColor: colors.card, borderRadius: radii.card, paddingVertical: 12, paddingHorizontal: 14, alignItems: 'center', minWidth: 100, minHeight: MIN_TOUCH },
});
