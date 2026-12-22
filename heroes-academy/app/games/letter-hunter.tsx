import { useMemo, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { content } from '../../src/content';
import { useHeavyContent } from '../../src/components/useHeavy';
import { colors, spacing } from '../../src/theme/colors';
import { ChoiceButton, HintBox, PrimaryButton, Card } from '../../src/components/ui';
import { GameShell, useRoundReward, type Difficulty } from '../../src/components/GameShell';
import { useTextScale, useSpeak } from '../../src/components/hooks';
import { recordAttempt, computeReward, grantReward } from '../../src/components/engineAdapter';
import { similarDistractors, classifyArabicError, letterDots, GAME_SKILL_TITLES } from '../../src/components/contentAdapter';
import Celebration from '../../src/components/Celebration';

export default function LetterHunter() {
  const scale = useTextScale();
  const speak = useSpeak();
  const [round, setRound] = useState(0);
  const [score, setScore] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [difficulty, setDifficulty] = useState<Difficulty>(1);
  const [practice, setPractice] = useState(false);
  const [mode, setMode] = useState<'hear' | 'inword'>('hear');
  const rr = useRoundReward();
  const letters = content.arabicLetters;
  const target = letters[(round * 3 + difficulty) % letters.length];
  const choices = useMemo(() => {
    const sim = similarDistractors(target.letter, difficulty >= 2 ? 'shape' : 'sound');
    const simLetters = sim.map((ch) => letters.find((l) => l.letter === ch)).filter(Boolean) as typeof letters;
    const others = letters.filter((l) => l.id !== target.id && !sim.includes(l.letter)).slice(round % 6, (round % 6) + 3);
    const pool = [...simLetters.slice(0, difficulty), ...others].slice(0, 3);
    return [target, ...pool].sort((a, b) => ((a.id.charCodeAt(3) + round) % 5) - ((b.id.charCodeAt(3) + round) % 5));
  }, [round, target, difficulty, letters]);
  const heavy = useHeavyContent();
  const wordWithTarget = useMemo(() => (heavy?.getArabicWords() ?? []).find((w) => w.letters.includes(target.letter)) ?? { word: target.word, emoji: target.emoji }, [target, heavy]);

  async function choose(id: string) {
    if (picked) return;
    const correct = id === target.id;
    setPicked(id);
    const chosen = letters.find((l) => l.id === id);
    const inputs = rr.rewardInputs(practice);
    await recordAttempt(mode === 'hear' ? 'ar-letter-sounds' : 'ar-letter-forms', correct, {
      independent: inputs.independent && correct ? true : inputs.hintLevel === 0,
      hintLevel: inputs.hintLevel,
      errorType: !correct && chosen ? classifyArabicError(target.letter, chosen.letter) : undefined,
    });
    if (correct) {
      setScore(score + 10);
      const r = computeReward({ base: 10, independent: inputs.independent, hintLevel: inputs.hintLevel });
      await grantReward(r);
      speak.successFeedback();
    } else { rr.noteWrong(); speak.gentleFeedback(); }
  }
  function newRound() { setRound(round + 1); setPicked(null); rr.reset(); }
  return (
    <GameShell gameId="letter-hunter" titleAr="🎯 صائد الحروف" skillTitleAr={GAME_SKILL_TITLES['letter-hunter']} instructionAr="اسمع صوت الحرف واصطده من بين الحروف المتشابهة"
      difficulty={difficulty} onDifficulty={(d) => { setDifficulty(d); newRound(); }} practice={practice} onPractice={setPractice}>
      <View style={s.row}>
        <ChoiceButton label="اسمع واصطد" state={mode === 'hear' ? 'selected' : 'idle'} onPress={() => { setMode('hear'); newRound(); }} />
        <ChoiceButton label="ابحث داخل كلمة" state={mode === 'inword' ? 'selected' : 'idle'} onPress={() => { setMode('inword'); newRound(); }} />
      </View>
      <Card>
        <Text style={{ fontSize: 16 * scale, color: colors.muted, textAlign: 'center' }}>النقاط: {score} — الجولة {round + 1}</Text>
        {mode === 'hear' ? (
          <PrimaryButton label="🔊 اسمع واصطد الحرف" color={colors.orange} onPress={() => speak.speakArabic(target.sound ?? target.name)} />
        ) : (
          <>
            <Text style={{ fontSize: 30 * scale, fontWeight: '800', color: colors.text, textAlign: 'center' }}>{wordWithTarget.emoji} {wordWithTarget.word}</Text>
            <Text style={{ fontSize: 17 * scale, color: colors.text, textAlign: 'center' }}>أي حرف في هذه الكلمة هو «{target.name}»؟</Text>
          </>
        )}
        <View style={s.row}>{choices.map((c) => (
          <ChoiceButton key={c.id} label={c.letter} big state={picked === c.id ? (c.id === target.id ? 'correct' : 'wrong') : picked && c.id === target.id ? 'correct' : 'idle'} onPress={() => choose(c.id)} />))}
        </View>
        <HintBox resetKey={`lh-${round}-${mode}`} ctx={{ answer: target.letter, skillId: 'ar-letter-sounds', exampleAr: `${letterDots(target.letter)} — ${target.letter} مثل ${target.word}` }} onHintLevelChange={rr.setHintLevel} />
        {picked && (
          <>
            <Celebration show={picked === target.id} />
            <Text style={{ fontSize: 17 * scale, fontWeight: '800', color: colors.text, textAlign: 'center' }}>{picked === target.id ? '🎉 اصطدته يا بطل!' : `💪 الحرف الصحيح هو «${target.letter}» (${target.name}) — حاول في الجولة التالية`}</Text>
            <PrimaryButton label="جولة جديدة" onPress={newRound} />
          </>
        )}
      </Card>
    </GameShell>
  );
}
const s = StyleSheet.create({ row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, justifyContent: 'center' } });
