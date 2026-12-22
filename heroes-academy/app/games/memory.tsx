import { useMemo, useState } from 'react';
import { View, Text, Pressable, StyleSheet, Animated } from 'react-native';
import { useEffect, useRef } from 'react';
import { content } from '../../src/content';
import { colors, radii, spacing } from '../../src/theme/colors';
import { ChoiceButton, PrimaryButton, Card } from '../../src/components/ui';
import { GameShell, useRoundReward, type Difficulty } from '../../src/components/GameShell';
import { useTextScale, useSpeak } from '../../src/components/hooks';
import { recordAttempt, computeReward, grantReward } from '../../src/components/engineAdapter';
import { GAME_SKILL_TITLES } from '../../src/components/contentAdapter';
import Celebration from '../../src/components/Celebration';
import { useHeavyContent } from '../../src/components/useHeavy';

type Mode = 'letter-sound' | 'word-emoji' | 'op-result';
interface CardT { key: string; pair: string; label: string; speakText?: string }
function buildCards(mode: Mode, round: number, pairs: number, arabicWords: { id: string; word: string; level: number; emoji: string }[]): CardT[] {
  const cards: CardT[] = [];
  if (mode === 'letter-sound') {
    content.arabicLetters.slice(round % 12, (round % 12) + pairs).forEach((l) => {
      cards.push({ key: `${l.id}-letter`, pair: l.id, label: l.letter, speakText: l.name });
      cards.push({ key: `${l.id}-sound`, pair: l.id, label: '🔊', speakText: l.sound ?? l.name });
    });
  } else if (mode === 'word-emoji') {
    arabicWords.filter((w) => w.level === 1).slice(round % 10, (round % 10) + pairs).forEach((w) => {
      cards.push({ key: `${w.id}-word`, pair: w.id, label: w.word, speakText: w.word });
      cards.push({ key: `${w.id}-emoji`, pair: w.id, label: w.emoji });
    });
  } else {
    const ops = [{ a: 2, b: 3 }, { a: 4, b: 1 }, { a: 5, b: 2 }, { a: 3, b: 3 }, { a: 6, b: 2 }, { a: 7, b: 1 }];
    ops.slice(round % 3, (round % 3) + pairs).forEach((o, i) => {
      cards.push({ key: `op-${i}`, pair: `op-${i}`, label: `${o.a}+${o.b}` });
      cards.push({ key: `res-${i}`, pair: `op-${i}`, label: String(o.a + o.b) });
    });
  }
  return cards.sort((a, b) => ((a.key.charCodeAt(2) + round) % 7) - ((b.key.charCodeAt(2) + round) % 7));
}
const SKILL_FOR_MODE: Record<Mode, string> = { 'letter-sound': 'ar-letter-sounds', 'word-emoji': 'ar-words-easy', 'op-result': 'math-add-concrete' };


function FlipCard({ visible, done, label, scale, onPress }: { visible: boolean; done: boolean; label: string; scale: number; onPress: () => void }) {
  const flip = useRef(new Animated.Value(visible ? 1 : 0)).current;
  useEffect(() => {
    Animated.timing(flip, { toValue: visible ? 1 : 0, duration: 280, useNativeDriver: true }).start();
  }, [visible, flip]);
  const rotateY = flip.interpolate({ inputRange: [0, 0.5, 1], outputRange: ['0deg', '90deg', '0deg'] });
  const popScale = flip.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, 0.9, 1] });
  return (
    <Animated.View style={{ transform: [{ rotateY }, { scale: popScale }] }}>
      <Pressable accessibilityLabel={visible ? `بطاقة ${label}` : 'بطاقة مخفية'} accessibilityRole="button" accessibilityHint="اضغط لقلب البطاقة"
        style={[s.card, done && s.done, visible && !done && s.open]} onPress={onPress}>
        <Text style={{ fontSize: 26 * scale, fontWeight: '800', color: done || visible ? colors.text : '#fff' }}>{visible ? label : '؟'}</Text>
      </Pressable>
    </Animated.View>
  );
}

export default function Memory() {
  const scale = useTextScale();
  const speak = useSpeak();
  const [mode, setMode] = useState<Mode>('letter-sound');
  const [difficulty, setDifficulty] = useState<Difficulty>(1);
  const [practice, setPractice] = useState(false);
  const [round, setRound] = useState(0);
  const [open, setOpen] = useState<string[]>([]);
  const [matched, setMatched] = useState<string[]>([]);
  const [moves, setMoves] = useState(0);
  const [peek, setPeek] = useState(false);
  const rr = useRoundReward();
  const pairs = difficulty === 1 ? 3 : difficulty === 2 ? 4 : 6;
  const heavy = useHeavyContent();
  const cards = useMemo(() => buildCards(mode, round, pairs, heavy?.getArabicWords() ?? []), [mode, round, pairs, heavy]);
  const won = matched.length === pairs;

  async function tap(c: CardT) {
    if (open.includes(c.key) || matched.includes(c.pair) || open.length >= 2) return;
    if (c.speakText) speak.speakArabic(c.speakText);
    const next = [...open, c.key]; setOpen(next);
    if (next.length === 2) {
      setMoves(moves + 1);
      const [a, b] = next.map((k) => cards.find((x) => x.key === k) as CardT);
      const ok = a.pair === b.pair;
      const inputs = rr.rewardInputs(practice);
      await recordAttempt(SKILL_FOR_MODE[mode], ok, { independent: inputs.independent, hintLevel: inputs.hintLevel });
      if (ok) {
        const m = [...matched, a.pair]; setMatched(m);
        const r = computeReward({ base: 6, independent: inputs.independent, hintLevel: inputs.hintLevel });
        await grantReward(r);
        if (m.length === pairs) { const bonus = computeReward({ base: 15, independent: inputs.independent, hintLevel: inputs.hintLevel }); await grantReward(bonus); }
      } else rr.noteWrong();
      setTimeout(() => setOpen([]), 900);
    }
  }
  function newRound() { setRound(round + 1); setOpen([]); setMatched([]); setMoves(0); setPeek(false); rr.reset(); }
  return (
    <GameShell gameId="memory" titleAr="🃏 لعبة الذاكرة" skillTitleAr={GAME_SKILL_TITLES.memory} instructionAr="اقلب بطاقتين وطابق الزوج الصحيح"
      difficulty={difficulty} onDifficulty={(d) => { setDifficulty(d); newRound(); }} practice={practice} onPractice={setPractice}>
      <View style={s.row}>
        <ChoiceButton label="حرف وصوت" state={mode === 'letter-sound' ? 'selected' : 'idle'} onPress={() => { setMode('letter-sound'); newRound(); }} />
        <ChoiceButton label="كلمة وصورة" state={mode === 'word-emoji' ? 'selected' : 'idle'} onPress={() => { setMode('word-emoji'); newRound(); }} />
        <ChoiceButton label="عملية وناتج" state={mode === 'op-result' ? 'selected' : 'idle'} onPress={() => { setMode('op-result'); newRound(); }} />
      </View>
      <Card>
        <Text style={{ fontSize: 15 * scale, color: colors.muted, textAlign: 'center' }}>المحاولات: {moves} — طابقت {matched.length} من {pairs}</Text>
        <View style={s.grid}>{cards.map((c) => {
          const visible = peek || open.includes(c.key) || matched.includes(c.pair);
          return <FlipCard key={c.key} visible={visible} done={matched.includes(c.pair)} label={c.label} scale={scale} onPress={() => tap(c)} />;
        })}</View>
        <PrimaryButton label={peek ? 'إخفاء البطاقات' : '💡 مساعدة: أرني البطاقات لحظة'} color={colors.orange} onPress={() => { setPeek(!peek); if (!peek) rr.setHintLevel(2); }} />
        {won && <><Celebration show intensity="big" /><Text style={{ fontSize: 18 * scale, fontWeight: '800', color: colors.text, textAlign: 'center' }}>🎉 فزت يا بطل! ذاكرة قوية</Text></>}
        <PrimaryButton label="جولة جديدة" color={colors.green} onPress={newRound} />
      </Card>
    </GameShell>
  );
}
const s = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, justifyContent: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, justifyContent: 'center' },
  card: { width: 76, height: 92, backgroundColor: colors.violet, borderRadius: radii.card, alignItems: 'center', justifyContent: 'center' },
  done: { backgroundColor: colors.correctBg },
  open: { backgroundColor: '#FCE7F3', borderWidth: 2, borderColor: '#DB2777' },
});
