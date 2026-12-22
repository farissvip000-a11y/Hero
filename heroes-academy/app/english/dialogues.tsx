import { useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import { colors, spacing, WORLD_THEMES } from '../../src/theme/colors';
import { ScreenHeader, ChoiceButton, PrimaryButton, Card, BidiText } from '../../src/components/ui';
import { useTextScale, useSpeak } from '../../src/components/hooks';
import { recordAttempt, computeReward, grantReward } from '../../src/components/engineAdapter';
import { useHeavyContent } from '../../src/components/useHeavy';
import Celebration from '../../src/components/Celebration';

type Tab = 'listening' | 'dialogues';

export default function EnglishDialogues() {
  const scale = useTextScale();
  const speak = useSpeak();
  const heavy = useHeavyContent();
  const { listening, dialogues } = useMemo(() => heavy?.getEnglishDialogues() ?? { listening: [], dialogues: [] }, [heavy]);
  const [tab, setTab] = useState<Tab>('listening');
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [score, setScore] = useState(0);
  const [heard, setHeard] = useState(false);

  const listenItem = listening[i % Math.max(listening.length, 1)];
  const dialogue = dialogues[i % Math.max(dialogues.length, 1)];
  const total = tab === 'listening' ? listening.length : dialogues.length;
  const done = i >= total;

  async function answer(v: string) {
    if (picked) return;
    const item = tab === 'listening' ? listenItem : dialogue;
    if (!item) return;
    const ok = v === item.answer;
    setPicked(v);
    await recordAttempt(tab === 'listening' ? 'en-listening' : 'en-vocab', ok, { independent: true, hintLevel: 0, errorType: ok ? undefined : 'comprehension' });
    if (ok) { setScore(score + 1); const r = computeReward({ base: 10, independent: true, hintLevel: 0 }); await grantReward(r); speak.successFeedback(); }
    else speak.gentleFeedback();
  }
  function next() { setI(i + 1); setPicked(null); setHeard(false); }
  function switchTab(t: Tab) { setTab(t); setI(0); setPicked(null); setScore(0); setHeard(false); }

  return (
    <ScrollView contentContainerStyle={s.wrap}>
      <ScreenHeader title="💬 English Dialogues" instructionAr="اسمع واختر المعنى أو الرد الصحيح" theme={WORLD_THEMES.english} />
      <View style={s.row}>
        <ChoiceButton label="🎧 Listening الاستماع" state={tab === 'listening' ? 'selected' : 'idle'} onPress={() => switchTab('listening')} />
        <ChoiceButton label="💬 Dialogues الحوارات" state={tab === 'dialogues' ? 'selected' : 'idle'} onPress={() => switchTab('dialogues')} />
      </View>
      {done ? (
        <Card>
          <Celebration show />
          <Text style={{ fontSize: 20 * scale, fontWeight: '800', color: colors.text, textAlign: 'center' }}>Well done! نتيجتك {score} من {total} 🎉</Text>
          <PrimaryButton label="العب من جديد" color={colors.green} onPress={() => switchTab(tab)} />
        </Card>
      ) : tab === 'listening' && listenItem ? (
        <Card>
          <Text style={{ fontSize: 14 * scale, color: colors.muted }}>تمرين {i + 1} من {listening.length}</Text>
          <Text style={{ fontSize: 17 * scale, fontWeight: '700', color: colors.text, textAlign: 'center' }}>Listen, then choose the meaning — اسمع ثم اختر المعنى</Text>
          <PrimaryButton label="🔊 Listen اسمع" color={colors.sky} onPress={() => { speak.speakEnglish(listenItem.audioText); setHeard(true); }} />
          {heard && <Text style={{ fontSize: 13 * scale, color: colors.muted, textAlign: 'center' }}>يمكنك السماع مرة أخرى قبل الإجابة</Text>}
          <View style={s.col}>
            {listenItem.options.map((o) => (
              <ChoiceButton key={o} label={o} state={picked === o ? (o === listenItem.answer ? 'correct' : 'wrong') : picked && o === listenItem.answer ? 'correct' : 'idle'} onPress={() => answer(o)} />
            ))}
          </View>
          {picked && (
            <>
              <Celebration show={picked === listenItem.answer} />
              <BidiText style={{ fontSize: 16 * scale, fontWeight: '800', color: colors.text, textAlign: 'center' }}>{picked === listenItem.answer ? '🎉 Correct! أحسنت' : `💪 You heard: "${listenItem.audioText}"`}</BidiText>
              <PrimaryButton label="Next التالي" color={colors.green} onPress={next} />
            </>
          )}
        </Card>
      ) : dialogue ? (
        <Card>
          <Text style={{ fontSize: 14 * scale, color: colors.muted }}>حوار {i + 1} من {dialogues.length}</Text>
          {dialogue.turns.map((t, idx) => (
            <View key={idx} style={{ gap: 4 }}>
              <BidiText style={{ fontSize: 18 * scale, color: colors.text }}>{`${t.speaker}: ${t.text}`}</BidiText>
              <PrimaryButton label={`🔊 Listen: ${t.speaker}`} color={colors.sky} onPress={() => speak.speakEnglish(t.text)} />
            </View>
          ))}
          <BidiText style={{ fontSize: 18 * scale, fontWeight: '800', color: colors.violet }}>{dialogue.prompt}</BidiText>
          <Text style={{ fontSize: 14 * scale, color: colors.muted }}>اختر الرد المناسب</Text>
          <View style={s.col}>
            {dialogue.options.map((o) => (
              <ChoiceButton key={o} label={o} state={picked === o ? (o === dialogue.answer ? 'correct' : 'wrong') : picked && o === dialogue.answer ? 'correct' : 'idle'} onPress={() => answer(o)} />
            ))}
          </View>
          {picked && (
            <>
              <Celebration show={picked === dialogue.answer} />
              <BidiText style={{ fontSize: 16 * scale, fontWeight: '800', color: colors.text, textAlign: 'center' }}>{picked === dialogue.answer ? '🎉 Great reply!' : `💪 The best reply: "${dialogue.answer}"`}</BidiText>
              <PrimaryButton label="Next التالي" color={colors.green} onPress={next} />
            </>
          )}
        </Card>
      ) : null}
    </ScrollView>
  );
}
const s = StyleSheet.create({
  wrap: { padding: spacing.lg, gap: spacing.md, backgroundColor: colors.bg, flexGrow: 1 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, justifyContent: 'center' },
  col: { gap: spacing.sm },
});
