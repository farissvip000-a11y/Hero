import { useState } from 'react';
import { View, Text, Pressable, StyleSheet, ScrollView } from 'react-native';
import { content } from '../../src/content';
import { recordAttempt, addXp } from '../../src/storage/progress';
import { speakEnglish } from '../../src/audio/speak';
import { colors, radii, spacing } from '../../src/theme/colors';
export default function EnglishWorld() {
  const [topic, setTopic] = useState<string | null>(null);
  const [quizFor, setQuizFor] = useState<string | null>(null); const [picked, setPicked] = useState<string | null>(null);
  const letter = content.englishLetters.find((l) => l.id === quizFor);
  async function answer(v: string) {
    if (!letter || picked) return; setPicked(v);
    const ok = v === letter.word; await recordAttempt(letter.id, ok); if (ok) await addXp(10);
  }
  if (letter) {
    const options = [letter, ...content.englishLetters.filter((l) => l.id !== letter.id).slice(0, 3)];
    return (
      <ScrollView contentContainerStyle={s.wrap}>
        <Text style={s.big}>{letter.upper}{letter.lower}</Text>
        <Text style={s.word}>{letter.emoji} {letter.word}</Text>
        <Text style={s.sub}>{letter.sentence} — sound: {letter.phonics}</Text>
        <Pressable style={s.speak} onPress={() => speakEnglish(`${letter.upper}. ${letter.word}. ${letter.sentence}`)}><Text style={s.speakText}>🔊 Listen and repeat</Text></Pressable>
        <Text style={s.q}>Which word starts with {letter.upper}?</Text>
        <View style={s.row}>{options.map((o) => (
          <Pressable key={o.id} onPress={() => answer(o.word)} style={[s.choice, picked === o.word && (o.word === letter.word ? s.good : s.bad)]}><Text style={s.choiceText}>{o.word}</Text></Pressable>))}
        </View>
        {picked && <Text style={s.fb}>{picked === letter.word ? '🎉 Great job!' : '💪 Try again'}</Text>}
        <Pressable onPress={() => { setQuizFor(null); setPicked(null); }}><Text style={s.back}>All letters</Text></Pressable>
      </ScrollView>);
  }
  const currentTopic = content.englishTopics.find((t) => t.id === topic);
  return (
    <ScrollView contentContainerStyle={s.wrap}>
      <Text style={s.title}>🌍 English Adventure</Text>
      <View style={s.row}>
        <Pressable style={[s.chip, !topic && s.chipOn]} onPress={() => setTopic(null)}><Text style={s.chipText}>Letters A-Z</Text></Pressable>
        {content.englishTopics.map((t) => (
          <Pressable key={t.id} style={[s.chip, topic === t.id && s.chipOn]} onPress={() => setTopic(t.id)}><Text style={s.chipText}>{t.title}</Text></Pressable>))}
      </View>
      {currentTopic ? (
        <View style={s.row}>{currentTopic.items.map((it) => (
          <Pressable key={it.word} style={s.cell} onPress={() => speakEnglish(it.word)}><Text style={s.wordSmall}>{it.emoji} {it.word}</Text><Text style={s.sub}>{it.arabic}</Text></Pressable>))}
        </View>
      ) : (
        <View style={s.row}>{content.englishLetters.map((item) => (
          <Pressable key={item.id} style={s.cell} onPress={() => setQuizFor(item.id)}><Text style={s.letter}>{item.upper}{item.lower}</Text><Text style={s.wordSmall}>{item.emoji} {item.word}</Text></Pressable>))}
        </View>)}
    </ScrollView>);
}
const s = StyleSheet.create({
  wrap: { padding: spacing.lg, gap: spacing.md, backgroundColor: colors.bg, alignItems: 'center' },
  title: { fontSize: 26, fontWeight: '800', color: colors.text },
  big: { fontSize: 90, fontWeight: '900', color: colors.sky },
  word: { fontSize: 28, fontWeight: '700', color: colors.text },
  sub: { fontSize: 15, color: colors.muted, textAlign: 'center' },
  speak: { backgroundColor: colors.sky, borderRadius: radii.button, paddingVertical: 12, paddingHorizontal: 26 },
  speakText: { color: '#fff', fontSize: 17, fontWeight: '700' },
  q: { fontSize: 19, fontWeight: '800', color: colors.text },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, justifyContent: 'center' },
  chip: { backgroundColor: colors.card, borderRadius: radii.chip, paddingVertical: 8, paddingHorizontal: 14 },
  chipOn: { backgroundColor: colors.gold },
  chipText: { fontSize: 14, fontWeight: '700', color: colors.text },
  cell: { backgroundColor: colors.card, borderRadius: radii.card, paddingVertical: 12, paddingHorizontal: 14, alignItems: 'center', minWidth: 100 },
  letter: { fontSize: 26, fontWeight: '800', color: colors.sky },
  wordSmall: { fontSize: 15, color: colors.text },
  choice: { backgroundColor: colors.card, borderRadius: radii.card, paddingVertical: 12, paddingHorizontal: 18 },
  good: { backgroundColor: '#BBF7D0' }, bad: { backgroundColor: '#FDE68A' },
  choiceText: { fontSize: 20, fontWeight: '800', color: colors.text },
  fb: { fontSize: 18, fontWeight: '700', color: colors.text },
  back: { color: colors.muted, fontSize: 16 },
});
