import { useMemo, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { colors, spacing } from '../../src/theme/colors';
import { ChoiceButton, HintBox, PrimaryButton, Card } from '../../src/components/ui';
import { GameShell, useRoundReward, type Difficulty } from '../../src/components/GameShell';
import { useTextScale, useSpeak } from '../../src/components/hooks';
import { recordAttempt, computeReward, grantReward, generateMathExercise } from '../../src/components/engineAdapter';
import { GAME_SKILL_TITLES, genSkillFor } from '../../src/components/contentAdapter';
import Celebration from '../../src/components/Celebration';

type Mode = 'order' | 'compare' | 'place' | 'fractions';
const SKILL_FOR_MODE: Record<Mode, string> = { order: 'math-compare-order', compare: 'math-counting', place: 'math-place-value', fractions: 'math-fractions' };

export default function NumberTrain() {
  const scale = useTextScale();
  const speak = useSpeak();
  const [mode, setMode] = useState<Mode>('order');
  const [difficulty, setDifficulty] = useState<Difficulty>(1);
  const [practice, setPractice] = useState(false);
  const [round, setRound] = useState(0);
  const [pickedSeq, setPickedSeq] = useState<number[]>([]);
  const [done, setDone] = useState<boolean | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const rr = useRoundReward();
  const start = (round * 3 + difficulty * 2) % 15;
  const target = useMemo(() => [start + 1, start + 2, start + 3, start + 4, start + 5], [start]);
  const shuffled = useMemo(() => [...target].sort((a, b) => ((a * 7 + round) % 5) - ((b * 7 + round) % 5)), [target, round]);
  const ex = useMemo(() => generateMathExercise(genSkillFor(SKILL_FOR_MODE[mode]), difficulty, 30 + round * 11), [mode, difficulty, round]);

  async function record(correct: boolean, errorType?: string) {
    const inputs = rr.rewardInputs(practice);
    await recordAttempt(SKILL_FOR_MODE[mode], correct, { independent: inputs.independent, hintLevel: inputs.hintLevel, errorType });
    if (correct) { const r = computeReward({ base: 12, independent: inputs.independent, hintLevel: inputs.hintLevel }); await grantReward(r); speak.successFeedback(); }
    else { rr.noteWrong(); speak.gentleFeedback(); }
  }
  async function tapSeq(n: number) {
    if (pickedSeq.includes(n) || done !== null) return;
    const next = [...pickedSeq, n]; setPickedSeq(next);
    if (next.length === target.length) {
      const ok = next.every((v, i) => v === target[i]);
      setDone(ok);
      await record(ok, !ok ? 'counting' : undefined);
    }
  }
  async function answerChoice(v: string) {
    if (picked) return;
    setPicked(v);
    await record(v === String(ex.answer));
  }
  function newRound() { setRound(round + 1); setPickedSeq([]); setDone(null); setPicked(null); rr.reset(); }
  return (
    <GameShell gameId="number-train" titleAr="🚆 قطار الأرقام" skillTitleAr={GAME_SKILL_TITLES['number-train']} instructionAr="رتّب الأعداد وقارن بينها"
      difficulty={difficulty} onDifficulty={(d) => { setDifficulty(d); newRound(); }} practice={practice} onPractice={setPractice}>
      <View style={s.row}>
        <ChoiceButton label="ترتيب" state={mode === 'order' ? 'selected' : 'idle'} onPress={() => { setMode('order'); newRound(); }} />
        <ChoiceButton label="مقارنة وعدّ" state={mode === 'compare' ? 'selected' : 'idle'} onPress={() => { setMode('compare'); newRound(); }} />
        <ChoiceButton label="قيمة مكانية" state={mode === 'place' ? 'selected' : 'idle'} onPress={() => { setMode('place'); newRound(); }} />
        <ChoiceButton label="كسور" state={mode === 'fractions' ? 'selected' : 'idle'} onPress={() => { setMode('fractions'); newRound(); }} />
      </View>
      <Card>
        {mode === 'order' ? (
          <>
            <Text style={{ fontSize: 16 * scale, color: colors.muted, textAlign: 'center' }}>رتّب الأرقام من الأصغر إلى الأكبر ليتحرك القطار</Text>
            <Text style={{ fontSize: 24 * scale, fontWeight: '700', color: colors.text, textAlign: 'center' }}>🚂 {pickedSeq.map((n) => `[${n}]`).join(' ') || '…'}</Text>
            <View style={s.row}>{shuffled.map((n) => (
              <ChoiceButton key={n} label={String(n)} big state={pickedSeq.includes(n) ? 'disabled' : 'idle'} onPress={() => tapSeq(n)} />))}
            </View>
            <HintBox resetKey={`nt-${round}`} ctx={{ answer: target.join('، '), skillId: 'math-compare-order', exampleAr: `ابدأ بأصغر عدد: ${target[0]}` }} onHintLevelChange={rr.setHintLevel} />
            {done !== null && <><Celebration show={done} /><Text style={{ fontSize: 17 * scale, fontWeight: '800', color: colors.text, textAlign: 'center' }}>{done ? '🎉 تحرك القطار! أحسنت' : `💪 الترتيب الصحيح: ${target.join('، ')}`}</Text><PrimaryButton label="قطار جديد" color={colors.green} onPress={newRound} /></>}
          </>
        ) : (
          <>
            {ex.visual ? <Text style={{ fontSize: 22 * scale, textAlign: 'center' }}>{ex.visual}</Text> : null}
            <Text style={{ fontSize: 22 * scale, fontWeight: '800', color: colors.text, textAlign: 'center' }}>{ex.prompt}</Text>
            <View style={s.row}>{ex.options.map((o) => (
              <ChoiceButton key={o} label={String(o)} big state={picked === String(o) ? (o === ex.answer ? 'correct' : 'wrong') : picked && o === ex.answer ? 'correct' : 'idle'} onPress={() => answerChoice(String(o))} />))}
            </View>
            <HintBox resetKey={ex.id} ctx={{ prompt: ex.prompt, answer: String(ex.answer), skillId: SKILL_FOR_MODE[mode] }} onHintLevelChange={rr.setHintLevel} />
            {picked && <><Celebration show={picked === String(ex.answer)} /><Text style={{ fontSize: 17 * scale, fontWeight: '800', color: colors.text, textAlign: 'center' }}>{picked === String(ex.answer) ? '🎉 صحيح يا بطل!' : `💪 الإجابة الصحيحة: ${ex.answer}`}</Text><PrimaryButton label="عربة جديدة" color={colors.green} onPress={newRound} /></>}
          </>
        )}
      </Card>
    </GameShell>
  );
}
const s = StyleSheet.create({ row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, justifyContent: 'center' } });
