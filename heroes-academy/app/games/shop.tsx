import { useMemo, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { colors, spacing } from '../../src/theme/colors';
import { ChoiceButton, HintBox, PrimaryButton, Card } from '../../src/components/ui';
import { hasClipForText } from '../../src/audio/speak';
import { GameShell, useRoundReward, type Difficulty } from '../../src/components/GameShell';
import { useTextScale, useSpeak } from '../../src/components/hooks';
import { recordAttempt, computeReward, grantReward, classifyMathError } from '../../src/components/engineAdapter';
import { GAME_SKILL_TITLES } from '../../src/components/contentAdapter';
import Celebration from '../../src/components/Celebration';

const ITEMS = [
  { e: '🍎', name: 'تفاحة', price: 3 }, { e: '🍌', name: 'موزة', price: 2 }, { e: '🧃', name: 'عصير', price: 4 },
  { e: '🍞', name: 'خبز', price: 5 }, { e: '🥛', name: 'لبن', price: 3 }, { e: '🍊', name: 'برتقالة', price: 4 },
  { e: '📚', name: 'كراسة', price: 7 }, { e: '✏️', name: 'قلم', price: 2 },
];
export default function Shop() {
  const scale = useTextScale();
  const speak = useSpeak();
  const [round, setRound] = useState(0);
  const [difficulty, setDifficulty] = useState<Difficulty>(1);
  const [practice, setPractice] = useState(false);
  const [stage, setStage] = useState<'total' | 'change'>('total');
  const [picked, setPicked] = useState<number | null>(null);
  const rr = useRoundReward();
  const a = ITEMS[round % ITEMS.length];
  const b = ITEMS[(round + 2) % ITEMS.length];
  const cItem = ITEMS[(round + 4) % ITEMS.length];
  const total = difficulty === 3 ? a.price + b.price + cItem.price : a.price + b.price;
  const paid = total + (difficulty === 1 ? 2 : 5);
  const change = paid - total;
  const answer = stage === 'total' ? total : change;
  const options = useMemo(() => [...new Set([answer, answer + 1, Math.max(0, answer - 1), answer + 2])].sort((x, y) => ((x + round) % 3) - ((y + round) % 3)), [answer, round]);
  const question = stage === 'total'
    ? `اشتريت ${a.e} ${a.name} بـ${a.price} و${b.e} ${b.name} بـ${b.price}${difficulty === 3 ? ` و${cItem.e} ${cItem.name} بـ${cItem.price}` : ''}. كم دفعت؟`
    : `دفعت ${paid} جنيهًا وثمن المشتريات ${total}. كم الباقي الذي يرجع إليك؟`;

  async function answerQ(v: number) {
    if (picked !== null) return;
    setPicked(v);
    const ok = v === answer;
    const inputs = rr.rewardInputs(practice);
    const err = !ok ? classifyMathError({ id: `shop-${round}`, skill: 'money', type: 'money', prompt: question, answer, options, stage: 'abstract', meta: { a: stage === 'total' ? a.price : paid, b: stage === 'total' ? b.price : total, op: stage === 'total' ? '+' : '-' } }, v) : undefined;
    await recordAttempt(stage === 'total' ? 'math-add-concrete' : 'math-money', ok, { independent: inputs.independent, hintLevel: inputs.hintLevel, errorType: err });
    if (ok) { const r = computeReward({ base: 10, independent: inputs.independent, hintLevel: inputs.hintLevel }); await grantReward(r); speak.successFeedback(); }
    else { rr.noteWrong(); speak.gentleFeedback(); }
  }
  function next() {
    if (stage === 'total') { setStage('change'); setPicked(null); }
    else { setRound(round + 1); setStage('total'); setPicked(null); rr.reset(); }
  }
  return (
    <GameShell gameId="shop" titleAr="🏪 متجر الأرقام" skillTitleAr={GAME_SKILL_TITLES.shop} instructionAr="اجمع الأسعار ثم احسب الباقي"
      difficulty={difficulty} onDifficulty={(d) => { setDifficulty(d); setRound(round + 1); setStage('total'); setPicked(null); }} practice={practice} onPractice={setPractice}>
      <Card>
        <Text style={{ fontSize: 14 * scale, color: colors.muted, textAlign: 'center' }}>{stage === 'total' ? 'الخطوة 1: مجموع الأسعار' : 'الخطوة 2: حساب الباقي'}</Text>
        <Text style={{ fontSize: 34, textAlign: 'center' }}>{a.e} {b.e}{difficulty === 3 ? ` ${cItem.e}` : ''}</Text>
        <Text style={{ fontSize: 20 * scale, fontWeight: '700', color: colors.text, textAlign: 'center', lineHeight: 30 * scale }}>{question}</Text>
        <PrimaryButton label={hasClipForText(question, 'ar') ? "🔊 اسمع السؤال" : "🔇 الصوت قيد التسجيل"} disabled={!hasClipForText(question, 'ar')} color={colors.sky} onPress={() => speak.speakArabic(question)} />
        <View style={s.row}>{options.map((o) => (
          <ChoiceButton key={o} label={`${o} 🪙`} big state={picked === o ? (o === answer ? 'correct' : 'wrong') : picked !== null && o === answer ? 'correct' : 'idle'} onPress={() => answerQ(o)} />))}
        </View>
        <HintBox resetKey={`shop-${round}-${stage}`} ctx={{ answer: String(answer), skillId: 'math-money', exampleAr: stage === 'total' ? `اجمع: ${a.price} + ${b.price}${difficulty === 3 ? ` + ${cItem.price}` : ''}` : `اطرح: ${paid} − ${total}` }} onHintLevelChange={rr.setHintLevel} />
        {picked !== null && (
          <>
            <Celebration show={picked === answer} />
            <Text style={{ fontSize: 17 * scale, fontWeight: '800', color: colors.text, textAlign: 'center' }}>
              {picked === answer ? '🎉 حساب صحيح يا بطل!' : stage === 'total' ? `💪 المجموع ${a.price} + ${b.price}${difficulty === 3 ? ` + ${cItem.price}` : ''} = ${total}` : `💪 الباقي ${paid} − ${total} = ${change}`}
            </Text>
            <PrimaryButton label={stage === 'total' ? 'احسب الباقي الآن' : 'زبون جديد'} color={colors.green} onPress={next} />
          </>
        )}
      </Card>
    </GameShell>
  );
}
const s = StyleSheet.create({ row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, justifyContent: 'center' } });
