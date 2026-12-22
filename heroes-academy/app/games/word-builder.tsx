import { useMemo, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { content } from '../../src/content';
import { colors, spacing } from '../../src/theme/colors';
import { ChoiceButton, HintBox, PrimaryButton, Card } from '../../src/components/ui';
import { GameShell, useRoundReward, type Difficulty } from '../../src/components/GameShell';
import { useTextScale, useSpeak } from '../../src/components/hooks';
import { recordAttempt, computeReward, grantReward, splitSyllables } from '../../src/components/engineAdapter';
import { GAME_SKILL_TITLES } from '../../src/components/contentAdapter';
import { useHeavyContent } from '../../src/components/useHeavy';
import Celebration from '../../src/components/Celebration';

export default function WordBuilder() {
  const scale = useTextScale();
  const speak = useSpeak();
  const [round, setRound] = useState(0);
  const [difficulty, setDifficulty] = useState<Difficulty>(1);
  const [practice, setPractice] = useState(false);
  const [mode, setMode] = useState<'letters' | 'syllables' | 'unseen'>('letters');
  const [built, setBuilt] = useState<string[]>([]);
  const [done, setDone] = useState<boolean | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const rr = useRoundReward();
  const heavy = useHeavyContent();
  const pool = useMemo(() => (heavy?.getArabicWords() ?? []).filter((w) => w.level === difficulty), [difficulty, heavy]);
  const word = pool[round % Math.max(pool.length, 1)] ?? heavy?.getArabicWords()[0] ?? { id: 'loading', word: '', level: 1, emoji: '⭐', letters: [] as string[] };
  const syllables = useMemo(() => (word ? splitSyllables(word.word) : []), [word]);
  const unseenDrills = useMemo(() => (heavy?.getArabicPhonicsStages() ?? []).flatMap((st) => st.drills.filter((d) => d.type === 'decode')), [heavy]);
  const unseen = unseenDrills[round % Math.max(unseenDrills.length, 1)];
  const tiles = useMemo(() => {
    const base = mode === 'syllables' ? syllables : word.letters;
    return [...base].sort((a, b) => ((a.charCodeAt(0) + round) % 5) - ((b.charCodeAt(0) + round) % 5));
  }, [mode, syllables, word, round]);

  async function finishBuild(next: string[]) {
    const correct = next.join('') === word.word;
    setDone(correct);
    const inputs = rr.rewardInputs(practice);
    await recordAttempt('ar-blending', correct, { independent: inputs.independent, hintLevel: inputs.hintLevel, errorType: !correct ? 'order' : undefined });
    if (correct) { const r = computeReward({ base: 12, independent: inputs.independent, hintLevel: inputs.hintLevel }); await grantReward(r); speak.successFeedback(); }
    else { rr.noteWrong(); speak.gentleFeedback(); }
  }
  async function tapTile(t: string) {
    if (done !== null) return;
    const next = [...built, t]; setBuilt(next);
    const targetLen = mode === 'syllables' ? syllables.length : word.letters.length;
    if (next.length === targetLen) await finishBuild(next);
  }
  async function answerUnseen(v: string) {
    if (!unseen || picked) return;
    const correct = v === unseen.answer;
    setPicked(v);
    const inputs = rr.rewardInputs(practice);
    await recordAttempt('ar-words-medium', correct, { independent: inputs.independent, hintLevel: inputs.hintLevel });
    if (correct) { const r = computeReward({ base: 12, independent: inputs.independent, hintLevel: inputs.hintLevel }); await grantReward(r); }
    else rr.noteWrong();
  }
  function newRound() { setRound(round + 1); setBuilt([]); setDone(null); setPicked(null); rr.reset(); }
  return (
    <GameShell gameId="word-builder" titleAr="🧩 تركيب الكلمات" skillTitleAr={GAME_SKILL_TITLES['word-builder']} instructionAr="ركّب الكلمة أو اقرأ كلمة جديدة"
      difficulty={difficulty} onDifficulty={(d) => { setDifficulty(d); newRound(); }} practice={practice} onPractice={setPractice}>
      <View style={s.row}>
        <ChoiceButton label="تركيب الحروف" state={mode === 'letters' ? 'selected' : 'idle'} onPress={() => { setMode('letters'); newRound(); }} />
        <ChoiceButton label="تركيب المقاطع" state={mode === 'syllables' ? 'selected' : 'idle'} onPress={() => { setMode('syllables'); newRound(); }} />
        <ChoiceButton label="كلمات جديدة" state={mode === 'unseen' ? 'selected' : 'idle'} onPress={() => { setMode('unseen'); newRound(); }} />
      </View>
      <Card>
        {mode === 'unseen' && unseen ? (
          <>
            <Text style={{ fontSize: 20 * scale, fontWeight: '800', color: colors.text, textAlign: 'center' }}>{unseen.promptAr}</Text>
            <View style={s.row}>{unseen.options.map((o) => (
              <ChoiceButton key={o} label={o} big state={picked === o ? (o === unseen.answer ? 'correct' : 'wrong') : picked && o === unseen.answer ? 'correct' : 'idle'} onPress={() => answerUnseen(o)} />))}
            </View>
            <HintBox resetKey={`wb-u-${round}`} ctx={{ answer: unseen.answer, skillId: 'ar-words-medium', exampleAr: unseen.hintAr }} onHintLevelChange={rr.setHintLevel} />
            {picked && <><Celebration show={picked === unseen.answer} /><Text style={{ fontSize: 16 * scale, fontWeight: '800', color: colors.text, textAlign: 'center' }}>{picked === unseen.answer ? '🎉 قرأت كلمة جديدة بنفسك!' : '💪 فكّك الكلمة إلى مقاطع وحاول مجددًا'}</Text><PrimaryButton label="كلمة جديدة" onPress={newRound} /></>}
          </>
        ) : (
          <>
            <Text style={{ fontSize: 56, textAlign: 'center' }}>{word.emoji}</Text>
            <PrimaryButton label="🔊 اسمع الكلمة" color={colors.sky} onPress={() => speak.speakArabic(word.word)} />
            <Text style={{ fontSize: 30 * scale, fontWeight: '800', color: colors.violet, textAlign: 'center' }}>{built.join(mode === 'syllables' ? ' - ' : '') || '…'}</Text>
            <View style={s.row}>{tiles.map((t, idx) => (
              <ChoiceButton key={`${t}-${idx}`} label={t} big onPress={() => tapTile(t)} />))}
            </View>
            <HintBox resetKey={`wb-${round}-${mode}`} ctx={{ answer: word.word, skillId: 'ar-blending', exampleAr: `المقاطع: ${syllables.join(' - ')}` }} onHintLevelChange={rr.setHintLevel} />
            {done !== null && <><Celebration show={done} /><Text style={{ fontSize: 17 * scale, fontWeight: '800', color: colors.text, textAlign: 'center' }}>{done ? '🎉 كوّنت الكلمة يا بطل!' : `💪 الكلمة هي: ${word.word}`}</Text><PrimaryButton label="كلمة جديدة" onPress={newRound} /></>}
          </>
        )}
      </Card>
    </GameShell>
  );
}
const s = StyleSheet.create({ row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, justifyContent: 'center' } });
