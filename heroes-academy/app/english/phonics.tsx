import { useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import { colors, spacing } from '../../src/theme/colors';
import { ScreenHeader, ChoiceButton, HintBox, PrimaryButton, Card, BidiText } from '../../src/components/ui';
import { useTextScale, useSpeak } from '../../src/components/hooks';
import { recordAttempt, computeReward, grantReward } from '../../src/components/engineAdapter';
import type { EnPhonicsStage } from '../../src/components/contentHeavy';
import { useHeavyContent } from '../../src/components/useHeavy';
import Celebration from '../../src/components/Celebration';

export default function EnglishPhonics() {
  const scale = useTextScale();
  const speak = useSpeak();
  const heavy = useHeavyContent();
  const { stages, sightWords } = useMemo(() => heavy?.getEnglishPhonics() ?? { stages: [], sightWords: [] }, [heavy]);
  const [stage, setStage] = useState<EnPhonicsStage | null>(null);
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [hintLevel, setHintLevel] = useState(0);
  const [score, setScore] = useState(0);
  // Round 2: unseen decoding sets + cumulative review
  const production = useMemo(() => heavy?.getEnglishProduction() ?? { sentenceBuilding: [], writingPrompts: [], decodingSets: [], sightWords: [], reviewSets: [] }, [heavy]);
  const [decodeSetIdx, setDecodeSetIdx] = useState(0);
  const [decodeWordIdx, setDecodeWordIdx] = useState(0);
  const [decodePicked, setDecodePicked] = useState<string | null>(null);
  const [decodeRevealed, setDecodeRevealed] = useState(false);
  const [reviewIdx, setReviewIdx] = useState(0);
  const [reviewPicked, setReviewPicked] = useState<string | null>(null);
  const decodeSet = production.decodingSets[decodeSetIdx % Math.max(production.decodingSets.length, 1)];
  const decodeWord = decodeSet?.words[decodeWordIdx % Math.max(decodeSet.words.length, 1)];
  const decodeOptions = decodeSet && decodeWord ? [decodeWord.word, ...decodeSet.words.filter((w) => w.word !== decodeWord.word).slice(0, 2).map((w) => w.word)] : [];
  const reviewSet = production.reviewSets[reviewIdx % Math.max(production.reviewSets.length, 1)];
  const reviewSentence = reviewSet?.sentences[0] ?? '';
  const reviewAnswer = reviewSet?.words.find((w) => reviewSentence.toLowerCase().includes(w.toLowerCase())) ?? reviewSet?.words[0] ?? '';
  const reviewOptions = reviewSet ? [reviewAnswer, ...reviewSet.words.filter((w) => w !== reviewAnswer).slice(0, 2)] : [];
  async function answerDecode(v: string) {
    if (!decodeSet || !decodeWord || decodePicked) return;
    const ok = v === decodeWord.word;
    setDecodePicked(v);
    await recordAttempt(decodeSet.skillId, ok, { independent: !decodeRevealed, hintLevel: decodeRevealed ? 2 : 0, errorType: ok ? undefined : 'sound' });
    if (ok) { const r = computeReward({ base: 10, independent: !decodeRevealed, hintLevel: decodeRevealed ? 2 : 0 }); await grantReward(r); }
  }
  async function answerReview(v: string) {
    if (!reviewSet || reviewPicked) return;
    const ok = v === reviewAnswer;
    setReviewPicked(v);
    const skillId = stages.find((st) => reviewSet.coversStages.includes(st.id))?.skillId ?? 'en-cvc';
    await recordAttempt(skillId, ok, { independent: true, hintLevel: 0, errorType: ok ? undefined : 'comprehension' });
    if (ok) { const r = computeReward({ base: 10, independent: true, hintLevel: 0 }); await grantReward(r); }
  }
  const drill = stage?.drills[i % Math.max(stage.drills.length, 1)];
  async function answer(v: string) {
    if (!stage || !drill || picked) return;
    const correct = v === drill.answer;
    setPicked(v);
    await recordAttempt(stage.skillId, correct, { independent: hintLevel === 0, hintLevel });
    if (correct) { setScore(score + 1); const r = computeReward({ base: 10, independent: hintLevel === 0, hintLevel }); await grantReward(r); }
  }
  if (!stage) return (
    <ScrollView contentContainerStyle={s.wrap}>
      <ScreenHeader title="🔊 English Phonics" instructionAr="أصوات الحروف ودمجها لقراءة كلمات" />
      {decodeSet && decodeWord && (
        <Card>
          <Text style={{ fontSize: 19 * scale, fontWeight: '800', color: colors.text }}>🔤 Unseen Words — كلمات لم تحفظها</Text>
          <Text style={{ fontSize: 14 * scale, color: colors.muted }}>اسمع الكلمة واخترها، أو اقرأها بنفسك ثم اكشف مقاطعها. مجموعة {decodeSetIdx + 1} من {production.decodingSets.length}</Text>
          <PrimaryButton label="🔊 Listen اسمع الكلمة" color={colors.sky} onPress={() => speak.speakEnglish(decodeWord.word)} />
          <View style={s.row}>
            {decodeOptions.map((o) => (
              <ChoiceButton key={o} label={o} big state={decodePicked === o ? (o === decodeWord.word ? 'correct' : 'wrong') : decodePicked && o === decodeWord.word ? 'correct' : 'idle'} onPress={() => answerDecode(o)} />
            ))}
          </View>
          {!decodeRevealed && <PrimaryButton label="اكشف المقاطع" color={colors.orange} onPress={() => setDecodeRevealed(true)} />}
          {decodeRevealed && <Text style={{ fontSize: 18 * scale, color: colors.text, textAlign: 'center' }}>{decodeWord.graphemes.join(' + ')}{decodeWord.isSightWord ? ' — كلمة بصرية' : ''}</Text>}
          {decodePicked && (
            <>
              <Celebration show={decodePicked === decodeWord.word} />
              <Text style={{ fontSize: 16 * scale, fontWeight: '800', color: colors.text, textAlign: 'center' }}>{decodePicked === decodeWord.word ? '🎉 You decoded it!' : `💪 The word is: ${decodeWord.word}`}</Text>
              <PrimaryButton label="كلمة جديدة" color={colors.green} onPress={() => { setDecodeWordIdx(decodeWordIdx + 1); setDecodePicked(null); setDecodeRevealed(false); }} />
              <PrimaryButton label="مجموعة أخرى" color={colors.violet} onPress={() => { setDecodeSetIdx(decodeSetIdx + 1); setDecodeWordIdx(0); setDecodePicked(null); setDecodeRevealed(false); }} />
            </>
          )}
        </Card>
      )}
      {reviewSet && (
        <Card>
          <Text style={{ fontSize: 19 * scale, fontWeight: '800', color: colors.text }}>🔁 Cumulative Review — مراجعة شاملة</Text>
          <Text style={{ fontSize: 14 * scale, color: colors.muted }}>اقرأ الجملة، ثم اختر الكلمة التي ظهرت فيها.</Text>
          <BidiText style={{ fontSize: 20 * scale, fontWeight: '800', color: colors.text, textAlign: 'center' }}>{reviewSentence}</BidiText>
          <PrimaryButton label="🔊 Listen اسمع الجملة" color={colors.sky} onPress={() => speak.speakEnglish(reviewSentence)} />
          <View style={s.row}>
            {reviewOptions.map((o) => (
              <ChoiceButton key={o} label={o} big state={reviewPicked === o ? (o === reviewAnswer ? 'correct' : 'wrong') : reviewPicked && o === reviewAnswer ? 'correct' : 'idle'} onPress={() => answerReview(o)} />
            ))}
          </View>
          {reviewPicked && (
            <>
              <Text style={{ fontSize: 16 * scale, fontWeight: '800', color: colors.text, textAlign: 'center' }}>{reviewPicked === reviewAnswer ? '🎉 Correct!' : `💪 The word was: ${reviewAnswer}`}</Text>
              <PrimaryButton label="مراجعة أخرى" color={colors.green} onPress={() => { setReviewIdx(reviewIdx + 1); setReviewPicked(null); }} />
            </>
          )}
        </Card>
      )}
      {stages.map((st) => (
        <Card key={st.id}>
          <Text style={{ fontSize: 20 * scale, fontWeight: '800', color: colors.text }}>{st.titleAr}</Text>
          <Text style={{ fontSize: 15 * scale, color: colors.muted }}>{st.descriptionAr} — {st.drills.length} تدريبات</Text>
          <PrimaryButton label="ابدأ التدريب" onPress={() => { setStage(st); setI(0); setScore(0); setPicked(null); }} />
        </Card>
      ))}
      <Card>
        <Text style={{ fontSize: 19 * scale, fontWeight: '800', color: colors.text }}>Sight Words — كلمات بصرية</Text>
        <Text style={{ fontSize: 14 * scale, color: colors.muted }}>كلمات قصيرة نقرأها مباشرة. اضغط لسماع الجملة.</Text>
        <View style={s.row}>
          {sightWords.map((w) => (
            <ChoiceButton key={w.word} label={`${w.word} 🔊`} onPress={() => speak.speakEnglish(w.sentence)} />
          ))}
        </View>
      </Card>
    </ScrollView>
  );
  const done = i >= stage.drills.length;
  return (
    <ScrollView contentContainerStyle={s.wrap}>
      <ScreenHeader title={stage.titleAr} instructionAr={stage.descriptionAr} onBack={() => setStage(null)} />
      {done ? (
        <Card>
          <Celebration show />
          <Text style={{ fontSize: 20 * scale, fontWeight: '800', color: colors.text, textAlign: 'center' }}>Well done! أجبت صحيحًا {score} من {stage.drills.length} 🎉</Text>
          <PrimaryButton label="مراحل الصوتيات" onPress={() => setStage(null)} />
          <PrimaryButton label="العب من جديد" color={colors.green} onPress={() => { setI(0); setScore(0); setPicked(null); }} />
        </Card>
      ) : drill && (
        <Card>
          <Text style={{ fontSize: 14 * scale, color: colors.muted }}>التدريب {i + 1} من {stage.drills.length}</Text>
          <BidiText style={{ fontSize: 21 * scale, fontWeight: '800', color: colors.text, textAlign: 'center' }}>{drill.promptAr}</BidiText>
          {drill.audioText && <PrimaryButton label="🔊 Listen" color={colors.sky} onPress={() => speak.speakEnglish(drill.audioText as string)} />}
          <View style={s.row}>
            {drill.options.map((o) => (
              <ChoiceButton key={o} label={o} big state={picked === o ? (o === drill.answer ? 'correct' : 'wrong') : picked && o === drill.answer ? 'correct' : 'idle'} onPress={() => answer(o)} />
            ))}
          </View>
          <HintBox resetKey={drill.id + i} ctx={{ prompt: drill.promptAr, answer: drill.answer, skillId: stage.skillId, exampleAr: drill.hintAr }} onHintLevelChange={setHintLevel} />
          {picked && (
            <>
              <Text style={{ fontSize: 17 * scale, fontWeight: '800', color: colors.text, textAlign: 'center' }}>{picked === drill.answer ? '🎉 Correct!' : `💪 The answer is: ${drill.answer}`}</Text>
              <PrimaryButton label="Next" color={colors.green} onPress={() => { setI(i + 1); setPicked(null); setHintLevel(0); }} />
            </>
          )}
        </Card>
      )}
    </ScrollView>
  );
}
const s = StyleSheet.create({
  wrap: { padding: spacing.lg, gap: spacing.md, backgroundColor: colors.bg, flexGrow: 1 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, justifyContent: 'center' },
});
