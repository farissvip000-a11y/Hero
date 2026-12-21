import { useEffect, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { colors, spacing } from '../../src/theme/colors';
import { ChoiceButton, HintBox, PrimaryButton, Card, BidiText } from '../../src/components/ui';
import { hasClipForText } from '../../src/audio/speak';
import { GameShell, useRoundReward, type Difficulty } from '../../src/components/GameShell';
import { useTextScale, useSpeak } from '../../src/components/hooks';
import { recordAttempt, computeReward, grantReward, getDueReviews, getWeakSkills, getPlacement } from '../../src/components/engineAdapter';
import { GAME_SKILL_TITLES, skillTitle } from '../../src/components/contentAdapter';
import { buildQuestionForSkill, type BankQuestion } from '../../src/components/questionBank';
import Celebration from '../../src/components/Celebration';

const GATES = 5;
export default function Maze() {
  const scale = useTextScale();
  const speak = useSpeak();
  const [difficulty, setDifficulty] = useState<Difficulty>(1);
  const [practice, setPractice] = useState(false);
  const [step, setStep] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [questions, setQuestions] = useState<BankQuestion[]>([]);
  const rr = useRoundReward();

  async function loadQuestions(d: Difficulty) {
    const due = await getDueReviews();
    const weak = await getWeakSkills();
    const placed = [await getPlacement('arabic'), await getPlacement('math'), await getPlacement('english')].filter(Boolean) as string[];
    const skillPool = [...new Set([...due, ...weak, ...placed, 'ar-letter-names', 'math-add-concrete', 'en-letter-names'])];
    const qs = Array.from({ length: GATES }, (_, i) => buildQuestionForSkill(skillPool[i % skillPool.length], 20 + i * 9, d));
    setQuestions(qs);
  }
  useEffect(() => { void loadQuestions(difficulty); }, [difficulty]);
  const gate = questions[step];

  async function answer(v: string) {
    if (!gate || picked) return;
    const ok = v === gate.answer;
    setPicked(v);
    const inputs = rr.rewardInputs(practice);
    await recordAttempt(gate.skillId, ok, { independent: inputs.independent, hintLevel: inputs.hintLevel });
    if (ok) { const r = computeReward({ base: 10, independent: inputs.independent, hintLevel: inputs.hintLevel }); await grantReward(r); speak.successFeedback(); }
    else { rr.noteWrong(); speak.gentleFeedback(); }
  }
  function restart() { setStep(0); setPicked(null); rr.reset(); void loadQuestions(difficulty); }
  return (
    <GameShell gameId="maze" titleAr="🌀 متاهة الأبطال" skillTitleAr={GAME_SKILL_TITLES.maze} instructionAr="كل بوابة تفتح بسؤال من مهاراتك الحالية. أجب صح لتتقدم"
      difficulty={difficulty} onDifficulty={(d) => { setDifficulty(d); setStep(0); setPicked(null); }} practice={practice} onPractice={setPractice}>
      <Card>
        <Text style={{ fontSize: 24 * scale, textAlign: 'center' }}>{'🧱'.repeat(step)}🦸{'⬜'.repeat(Math.max(0, GATES - step))}🏁</Text>
        {!gate ? (
          <>
            <Celebration show intensity="big" />
            <Text style={{ fontSize: 20 * scale, fontWeight: '800', color: colors.text, textAlign: 'center' }}>🏆 وصلت نهاية المتاهة يا بطل!</Text>
            <PrimaryButton label="العب مرة أخرى" color={colors.green} onPress={restart} />
          </>
        ) : (
          <>
            <Text style={{ fontSize: 14 * scale, color: colors.muted, textAlign: 'center' }}>بوابة {step + 1} من {GATES} — مهارة: {skillTitle(gate.skillId)}</Text>
            {gate.visual ? <Text style={{ fontSize: 22 * scale, textAlign: 'center' }}>{gate.visual}</Text> : null}
            <BidiText style={{ fontSize: 22 * scale, fontWeight: '800', color: colors.text, textAlign: 'center' }}>{gate.promptAr}</BidiText>
            <PrimaryButton label={hasClipForText(gate.audioText ?? gate.promptAr, gate.audioEnglish ? 'en' : 'ar') ? "🔊 اسمع السؤال" : "🔇 الصوت قيد التسجيل"} disabled={!hasClipForText(gate.audioText ?? gate.promptAr, gate.audioEnglish ? 'en' : 'ar')} color={colors.sky} onPress={() => (gate.audioEnglish ? speak.speakEnglish(gate.audioText ?? gate.promptAr) : speak.speakArabic(gate.audioText ?? gate.promptAr))} />
            <View style={s.row}>{gate.options.map((o) => (
              <ChoiceButton key={o} label={o} big state={picked === o ? (o === gate.answer ? 'correct' : 'wrong') : picked && o === gate.answer ? 'correct' : 'idle'} onPress={() => answer(o)} />))}
            </View>
            <HintBox resetKey={`maze-${step}-${gate.skillId}`} ctx={{ prompt: gate.promptAr, answer: gate.answer, skillId: gate.skillId }} onHintLevelChange={rr.setHintLevel} />
            {picked && (
              <>
                <Text style={{ fontSize: 17 * scale, fontWeight: '800', color: colors.text, textAlign: 'center' }}>{picked === gate.answer ? '🎉 فتحت البوابة!' : '💪 البوابة تحتاج مفتاحًا آخر، جرّب مجددًا'}</Text>
                <PrimaryButton label={picked === gate.answer ? 'تقدّم' : 'حاول مجددًا'} onPress={() => { if (picked === gate.answer) setStep(step + 1); setPicked(null); rr.reset(); }} />
              </>
            )}
          </>
        )}
      </Card>
    </GameShell>
  );
}
const s = StyleSheet.create({ row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, justifyContent: 'center' } });
