import { useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import { colors, spacing } from '../../src/theme/colors';
import { ScreenHeader, ChoiceButton, HintBox, PrimaryButton, Card, BidiText } from '../../src/components/ui';
import { useTextScale, useSpeak } from '../../src/components/hooks';
import { recordAttempt, computeReward, grantReward, checkSentenceBuild, sentenceBuildFeedback, checkIndependentSentence } from '../../src/components/engineAdapter';
import { useHeavyContent } from '../../src/components/useHeavy';
import Celebration from '../../src/components/Celebration';

export default function EnglishWriting() {
  const scale = useTextScale();
  const speak = useSpeak();
  const heavy = useHeavyContent();
  const exercises = useMemo(() => heavy?.getEnglishWriting() ?? [], [heavy]);
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [built, setBuilt] = useState<string[]>([]);
  const [checked, setChecked] = useState<boolean | null>(null);
  const [hintLevel, setHintLevel] = useState(0);
  const [score, setScore] = useState(0);
  // Round 2: sentence building + independent writing
  const production = useMemo(() => heavy?.getEnglishProduction() ?? { sentenceBuilding: [], writingPrompts: [], decodingSets: [], sightWords: [], reviewSets: [] }, [heavy]);
  const [mode, setMode] = useState<'exercises' | 'build' | 'write'>('exercises');
  const [bIdx, setBIdx] = useState(0);
  const [bBuilt, setBBuilt] = useState<string[]>([]);
  const [bChecked, setBChecked] = useState<boolean | null>(null);
  const [wIdx, setWIdx] = useState(0);
  const [wBuilt, setWBuilt] = useState<string[]>([]);
  const [wResult, setWResult] = useState<{ ok: boolean; unknownWords: string[]; wordCount: number } | null>(null);
  const buildItem = production.sentenceBuilding[bIdx % Math.max(production.sentenceBuilding.length, 1)];
  const writePrompt = production.writingPrompts[wIdx % Math.max(production.writingPrompts.length, 1)];
  async function checkProductionBuild() {
    if (!buildItem || bChecked !== null) return;
    const ok = checkSentenceBuild(bBuilt, buildItem.target);
    setBChecked(ok);
    await recordAttempt('en-writing', ok, { independent: true, hintLevel: 0, errorType: ok ? undefined : 'order' });
    if (ok) { const r = computeReward({ base: 12, independent: true, hintLevel: 0 }); await grantReward(r); speak.speakEnglish(buildItem.target); }
  }
  async function checkProductionWrite() {
    if (!writePrompt || wResult) return;
    const res = checkIndependentSentence(wBuilt.join(' '), writePrompt.wordBank, production.sightWords.map((x) => x.word), writePrompt.minWords);
    setWResult(res);
    await recordAttempt('en-writing', res.ok, { independent: true, hintLevel: 0, errorType: res.ok ? undefined : 'comprehension' });
    if (res.ok) { const r = computeReward({ base: 15, independent: true, hintLevel: 0 }); await grantReward(r); speak.speakEnglish(wBuilt.join(' ')); }
  }
  const ex = exercises[i % Math.max(exercises.length, 1)];
  const isBuild = ex?.type === 'build-sentence';
  const choiceOptions = useMemo(() => {
    if (!ex) return [];
    if (ex.options?.length) return ex.options;
    if (ex.type === 'copy-letter') {
      const pool = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz'.split('').filter((ch) => ch !== ex.answer);
      return [ex.answer, pool[i % 20], pool[(i + 7) % 20], pool[(i + 13) % 20]];
    }
    const words = exercises.filter((e) => e.type === 'copy-word' && e.answer !== ex.answer).map((e) => e.answer);
    return [ex.answer, ...words.slice(i % 3, (i % 3) + 3)];
  }, [ex, exercises, i]);

  async function record(correct: boolean) {
    await recordAttempt('en-writing', correct, { independent: hintLevel === 0, hintLevel });
    if (correct) { setScore(score + 1); const r = computeReward({ base: 12, independent: hintLevel === 0, hintLevel }); await grantReward(r); }
  }
  async function answerChoice(v: string) {
    if (!ex || picked) return;
    setPicked(v);
    await record(v === ex.answer);
  }
  async function checkBuild() {
    if (!ex || checked !== null) return;
    const ok = built.join(' ') === ex.answer.replace(/\.$/, '');
    setChecked(ok);
    await record(ok);
    if (ok) speak.speakEnglish(ex.answer);
  }
  function next() { setI(i + 1); setPicked(null); setBuilt([]); setChecked(null); setHintLevel(0); }
  if (!ex) return (<View style={s.wrap}><ScreenHeader title="✍️ English Writing" /><Text style={{ fontSize: 16 * scale, color: colors.text }}>لا توجد تمارين بعد</Text></View>);
  const done = i >= exercises.length;
  return (
    <ScrollView contentContainerStyle={s.wrap}>
      <ScreenHeader title="✍️ English Writing" instructionAr="رتّب الكلمات واكتب جملك بنفسك" />
      <View style={s.row}>
        <ChoiceButton label="تمارين" state={mode === 'exercises' ? 'selected' : 'idle'} onPress={() => setMode('exercises')} />
        <ChoiceButton label="🧩 بناء الجمل" state={mode === 'build' ? 'selected' : 'idle'} onPress={() => setMode('build')} />
        <ChoiceButton label="✍️ اكتب جملتك" state={mode === 'write' ? 'selected' : 'idle'} onPress={() => setMode('write')} />
      </View>
      {mode === 'build' && buildItem && (
        <Card>
          <Text style={{ fontSize: 14 * scale, color: colors.muted }}>جملة {bIdx + 1} من {production.sentenceBuilding.length} — اضغط الكلمات بالترتيب الصحيح</Text>
          <Text style={{ fontSize: 20 * scale, fontWeight: '800', color: colors.violet, textAlign: 'center' }}>{bBuilt.join(' ') || '…'}</Text>
          {bChecked !== null && (
            <Text style={{ fontSize: 14 * scale, color: colors.text, textAlign: 'center' }}>
              {sentenceBuildFeedback(bBuilt, buildItem.target).correctPositions.map((c, idx) => `${buildItem.words[idx]} ${c ? '✓' : '✗'}`).join('  ')}
            </Text>
          )}
          <View style={s.row}>
            {buildItem.scrambled.map((w, idx) => (
              <ChoiceButton key={`${w}-${idx}`} label={w} state={bBuilt.filter((x) => x === w).length >= buildItem.scrambled.filter((x) => x === w).length && bBuilt.includes(w) ? 'disabled' : 'idle'} onPress={() => setBBuilt([...bBuilt, w])} />
            ))}
          </View>
          <View style={s.row}>
            <PrimaryButton label="امسح كلمة" color={colors.orange} onPress={() => setBBuilt(bBuilt.slice(0, -1))} />
            <PrimaryButton label="تحقق" color={colors.green} onPress={checkProductionBuild} />
          </View>
          {bChecked !== null && (
            <>
              <Celebration show={bChecked} />
              <Text style={{ fontSize: 16 * scale, fontWeight: '800', color: colors.text, textAlign: 'center' }}>{bChecked ? '🎉 Perfect sentence!' : `💪 الجملة الصحيحة: ${buildItem.target}`}</Text>
              <PrimaryButton label="جملة جديدة" onPress={() => { setBIdx(bIdx + 1); setBBuilt([]); setBChecked(null); }} />
            </>
          )}
        </Card>
      )}
      {mode === 'write' && writePrompt && (
        <Card>
          <Text style={{ fontSize: 14 * scale, color: colors.muted }}>كتابة مستقلة {wIdx + 1} من {production.writingPrompts.length}</Text>
          <BidiText style={{ fontSize: 18 * scale, fontWeight: '800', color: colors.text }}>{writePrompt.promptEn}</BidiText>
          <Text style={{ fontSize: 15 * scale, color: colors.text }}>{writePrompt.promptAr}</Text>
          <Text style={{ fontSize: 13 * scale, color: colors.muted }}>مثال: {writePrompt.example} — كوّن جملة من {writePrompt.minWords} كلمات على الأقل من بنك الكلمات</Text>
          <Text style={{ fontSize: 20 * scale, fontWeight: '800', color: colors.violet, textAlign: 'center' }}>{wBuilt.join(' ') || '…'}</Text>
          <View style={s.row}>
            {writePrompt.wordBank.map((w, idx) => (
              <ChoiceButton key={`${w}-${idx}`} label={w} onPress={() => setWBuilt([...wBuilt, w])} />
            ))}
          </View>
          <View style={s.row}>
            <PrimaryButton label="امسح كلمة" color={colors.orange} onPress={() => setWBuilt(wBuilt.slice(0, -1))} />
            <PrimaryButton label="🔊 اسمع جملتي" color={colors.sky} onPress={() => speak.speakEnglish(wBuilt.join(' '))} />
            <PrimaryButton label="تحقق" color={colors.green} onPress={checkProductionWrite} />
          </View>
          {wResult && (
            <>
              <Celebration show={wResult.ok} />
              <Text style={{ fontSize: 16 * scale, fontWeight: '800', color: colors.text, textAlign: 'center' }}>
                {wResult.ok ? '🎉 كتبت جملة بنفسك يا بطل!' : wResult.wordCount < writePrompt.minWords ? `💪 جملتك قصيرة: ${wResult.wordCount} كلمات، نحتاج ${writePrompt.minWords} على الأقل` : `💪 كلمات خارج البنك: ${wResult.unknownWords.join('، ')}`}
              </Text>
              <PrimaryButton label="موضوع جديد" onPress={() => { setWIdx(wIdx + 1); setWBuilt([]); setWResult(null); }} />
            </>
          )}
        </Card>
      )}
      {mode === 'exercises' && (done ? (
        <Card>
          <Celebration show />
          <Text style={{ fontSize: 20 * scale, fontWeight: '800', color: colors.text, textAlign: 'center' }}>Great writing! نتيجتك {score} من {exercises.length} 🎉</Text>
          <PrimaryButton label="العب من جديد" color={colors.green} onPress={() => { setI(0); setScore(0); next(); }} />
        </Card>
      ) : (
        <Card>
          <Text style={{ fontSize: 14 * scale, color: colors.muted }}>التمرين {i + 1} من {exercises.length}</Text>
          <BidiText style={{ fontSize: 20 * scale, fontWeight: '800', color: colors.text, textAlign: 'center' }}>{ex.prompt}</BidiText>
          {isBuild ? (
            <>
              <Text style={{ fontSize: 20 * scale, fontWeight: '800', color: colors.violet, textAlign: 'center' }}>{built.join(' ') || '…'}</Text>
              <View style={s.row}>
                {(ex.options ?? []).map((w, idx) => (
                  <ChoiceButton key={`${w}-${idx}`} label={w} state={built.includes(w) ? 'disabled' : 'idle'} onPress={() => setBuilt([...built, w])} />
                ))}
              </View>
              <View style={s.row}>
                <PrimaryButton label="امسح كلمة" color={colors.orange} onPress={() => setBuilt(built.slice(0, -1))} />
                <PrimaryButton label="تحقق" color={colors.green} onPress={checkBuild} />
              </View>
              {checked !== null && (
                <>
                  <Celebration show={checked} />
                  <Text style={{ fontSize: 16 * scale, fontWeight: '800', color: colors.text, textAlign: 'center' }}>{checked ? '🎉 Perfect sentence!' : `💪 الجملة الصحيحة: ${ex.answer}`}</Text>
                  <PrimaryButton label="تمرين جديد" onPress={next} />
                </>
              )}
            </>
          ) : (
            <>
              <View style={s.row}>
                {choiceOptions.map((o) => (
                  <ChoiceButton key={o} label={o} big state={picked === o ? (o === ex.answer ? 'correct' : 'wrong') : picked && o === ex.answer ? 'correct' : 'idle'} onPress={() => answerChoice(o)} />
                ))}
              </View>
              {picked && (
                <>
                  <Celebration show={picked === ex.answer} />
                  <Text style={{ fontSize: 16 * scale, fontWeight: '800', color: colors.text, textAlign: 'center' }}>{picked === ex.answer ? '🎉 Correct!' : `💪 The answer is: ${ex.answer}`}</Text>
                  <PrimaryButton label="تمرين جديد" onPress={next} />
                </>
              )}
            </>
          )}
          <HintBox resetKey={ex.id + i} ctx={{ prompt: ex.prompt, answer: ex.answer, skillId: 'en-writing', exampleAr: ex.hint }} onHintLevelChange={setHintLevel} />
        </Card>
      ))}
    </ScrollView>
  );
}
const s = StyleSheet.create({
  wrap: { padding: spacing.lg, gap: spacing.md, backgroundColor: colors.bg, flexGrow: 1 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, justifyContent: 'center' },
});
