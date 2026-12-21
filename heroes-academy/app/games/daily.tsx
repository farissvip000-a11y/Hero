import { useEffect, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { colors, spacing } from '../../src/theme/colors';
import { ChoiceButton, HintBox, PrimaryButton, Card, BidiText } from '../../src/components/ui';
import { hasClipForText } from '../../src/audio/speak';
import { GameShell, useRoundReward, type Difficulty } from '../../src/components/GameShell';
import { useTextScale, useSpeak } from '../../src/components/hooks';
import { recordAttempt, computeReward, grantReward, getDueReviews, getWeakSkills } from '../../src/components/engineAdapter';
import { GAME_SKILL_TITLES, skillTitle } from '../../src/components/contentAdapter';
import { buildQuestionForSkill, type BankQuestion } from '../../src/components/questionBank';
import Celebration from '../../src/components/Celebration';

export default function Daily() {
  const scale = useTextScale();
  const speak = useSpeak();
  const [difficulty, setDifficulty] = useState<Difficulty>(1);
  const [practice, setPractice] = useState(false);
  const [questions, setQuestions] = useState<BankQuestion[]>([]);
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [score, setScore] = useState(0);
  const rr = useRoundReward();

  async function load(d: Difficulty) {
    const daySeed = new Date().getDate() + new Date().getMonth() * 31;
    const due = await getDueReviews();
    const weak = await getWeakSkills();
    const pool = [...new Set([...due, ...weak, 'ar-letter-names', 'math-add-concrete', 'en-letter-names', 'ar-words-easy', 'math-sub-borrow'])];
    const seen = new Set<string>();
    const qs: BankQuestion[] = [];
    let seed = daySeed;
    while (qs.length < 6 && seed < daySeed + 60) {
      const q = buildQuestionForSkill(pool[seed % pool.length], seed * 3 + 1, d);
      const key = `${q.skillId}|${q.promptAr}|${q.answer}`;
      if (!seen.has(key)) { seen.add(key); qs.push(q); }
      seed += 1;
    }
    setQuestions(qs);
  }
  useEffect(() => { void load(difficulty); }, [difficulty]);
  const q = questions[i];

  async function answer(v: string) {
    if (!q || picked) return;
    const ok = v === q.answer;
    setPicked(v);
    const inputs = rr.rewardInputs(practice);
    await recordAttempt(q.skillId, ok, { independent: inputs.independent, hintLevel: inputs.hintLevel });
    if (ok) {
      setScore(score + 1);
      const r = computeReward({ base: 10, independent: inputs.independent, hintLevel: inputs.hintLevel, retentionPass: i === questions.length - 1 });
      await grantReward(r);
      speak.successFeedback();
    } else { rr.noteWrong(); speak.gentleFeedback(); }
  }
  return (
    <GameShell gameId="daily" titleAr="📅 التحدي اليومي" skillTitleAr={GAME_SKILL_TITLES.daily} instructionAr="تحدٍّ قصير من مهاراتك الحالية"
      difficulty={difficulty} onDifficulty={(d) => { setDifficulty(d); setI(0); setPicked(null); setScore(0); }} practice={practice} onPractice={setPractice}>
      <Card>
        {!q ? (
          <>
            <Celebration show intensity="big" />
            <Text style={{ fontSize: 20 * scale, fontWeight: '800', color: colors.text, textAlign: 'center' }}>📅 أنهيت تحدي اليوم! نتيجتك: {score} من {questions.length} 🎉</Text>
            <Text style={{ fontSize: 15 * scale, color: colors.muted, textAlign: 'center' }}>عد غدًا لتحدٍّ جديد، أو تدرّب الآن على مهارة تحبها.</Text>
            <PrimaryButton label="تحدٍّ آخر الآن" color={colors.green} onPress={() => { setI(0); setScore(0); setPicked(null); void load(difficulty); }} />
          </>
        ) : (
          <>
            <Text style={{ fontSize: 14 * scale, color: colors.muted, textAlign: 'center' }}>السؤال {i + 1} من {questions.length} — مهارة: {skillTitle(q.skillId)}</Text>
            {q.visual ? <Text style={{ fontSize: 22 * scale, textAlign: 'center' }}>{q.visual}</Text> : null}
            <BidiText style={{ fontSize: 21 * scale, fontWeight: '800', color: colors.text, textAlign: 'center' }}>{q.promptAr}</BidiText>
            <PrimaryButton label={hasClipForText(q.audioText ?? q.promptAr, q.audioEnglish ? 'en' : 'ar') ? "🔊 اسمع السؤال" : "🔇 الصوت قيد التسجيل"} disabled={!hasClipForText(q.audioText ?? q.promptAr, q.audioEnglish ? 'en' : 'ar')} color={colors.sky} onPress={() => (q.audioEnglish ? speak.speakEnglish(q.audioText ?? q.promptAr) : speak.speakArabic(q.audioText ?? q.promptAr))} />
            <View style={s.row}>{q.options.map((o) => (
              <ChoiceButton key={o} label={o} big state={picked === o ? (o === q.answer ? 'correct' : 'wrong') : picked && o === q.answer ? 'correct' : 'idle'} onPress={() => answer(o)} />))}
            </View>
            <HintBox resetKey={`daily-${i}-${q.skillId}`} ctx={{ prompt: q.promptAr, answer: q.answer, skillId: q.skillId }} onHintLevelChange={rr.setHintLevel} />
            {picked && (
              <>
                <Text style={{ fontSize: 16 * scale, fontWeight: '800', color: colors.text, textAlign: 'center' }}>{picked === q.answer ? '🎉 صحيح!' : `💪 الإجابة الصحيحة: ${q.answer}`}</Text>
                <PrimaryButton label="التالي" color={colors.green} onPress={() => { setI(i + 1); setPicked(null); rr.reset(); }} />
              </>
            )}
          </>
        )}
      </Card>
    </GameShell>
  );
}
const s = StyleSheet.create({ row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, justifyContent: 'center' } });
