import { useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import { router } from 'expo-router';
import { colors, spacing, WORLD_THEMES } from '../src/theme/colors';
import { ScreenHeader, ChoiceButton, PrimaryButton, Card } from '../src/components/ui';
import { useTextScale, useSpeak } from '../src/components/hooks';
import { recordAttempt, computeReward, grantReward, recordActivityType } from '../src/components/engineAdapter';
import type { NormalizedStory } from '../src/components/contentHeavy';
import { useHeavyContent } from '../src/components/useHeavy';
import Celebration from '../src/components/Celebration';

export default function Stories() {
  const scale = useTextScale();
  const speak = useSpeak();
  const heavy = useHeavyContent();
  const stories = useMemo(() => heavy?.getStories() ?? [], [heavy]);
  const [level, setLevel] = useState(1);
  const [open, setOpen] = useState<NormalizedStory | null>(null);
  const [independent, setIndependent] = useState(false);
  const [diacritized, setDiacritized] = useState(true);
  const [qIdx, setQIdx] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [order, setOrder] = useState<string[]>([]);
  const [orderChecked, setOrderChecked] = useState<boolean | null>(null);
  const [score, setScore] = useState(0);
  const question = open?.questions[qIdx];
  const shuffledEvents = useMemo(() => {
    if (!question?.orderAnswer) return [];
    return [...question.orderAnswer].sort((a, b) => ((a.charCodeAt(0) + a.length) % 5) - ((b.charCodeAt(0) + b.length) % 5));
  }, [question]);

  async function record(correct: boolean) {
    await recordAttempt(`ar-stories-l${open?.level ?? 1}`, correct, { independent, hintLevel: 0 });
    if (correct) { setScore(score + 1); const r = computeReward({ base: 15, independent, hintLevel: 0 }); await grantReward(r); }
  }
  async function answer(v: string) {
    if (!question || picked) return;
    setPicked(v);
    await record(v === question.answer);
  }
  async function checkOrder() {
    if (!question?.orderAnswer || orderChecked !== null) return;
    const ok = order.length === question.orderAnswer.length && order.every((v, i) => v === question.orderAnswer?.[i]);
    setOrderChecked(ok);
    await record(ok);
  }
  function nextQuestion() { setQIdx(qIdx + 1); setPicked(null); setOrder([]); setOrderChecked(null); }
  function closeStory() { setOpen(null); setQIdx(0); setPicked(null); setOrder([]); setOrderChecked(null); setScore(0); }

  if (open) {
    const sentences = diacritized && open.level === 1 ? open.sentencesDiacritized : open.sentences;
    return (
      <ScrollView contentContainerStyle={s.wrap}>
        <ScreenHeader title={`${open.emoji} ${open.title}`} instructionAr="اقرأ القصة ثم أجب عن الأسئلة" onBack={closeStory} />
        <Card>
          <View style={s.row}>
            <ChoiceButton label="🔊 وضع الاستماع" state={!independent ? 'selected' : 'idle'} onPress={() => setIndependent(false)} />
            <ChoiceButton label="📖 قراءة مستقلة" state={independent ? 'selected' : 'idle'} onPress={() => setIndependent(true)} />
            {open.level === 1 && <ChoiceButton label={diacritized ? 'التشكيل: يعمل ✓' : 'التشكيل: متوقف'} state={diacritized ? 'selected' : 'idle'} onPress={() => setDiacritized(!diacritized)} />}
          </View>
          {open.characters?.length ? <Text style={{ fontSize: 14 * scale, color: colors.muted }}>الشخصيات: {open.characters.join('، ')}{open.place ? ` — المكان: ${open.place}` : ''}</Text> : null}
          {sentences.map((sen) => (
            <View key={sen} style={{ gap: 4 }}>
              <Text style={{ fontSize: 21 * scale, color: colors.text, lineHeight: 32 * scale }}>{sen}</Text>
              {!independent && <PrimaryButton label="🔊 اسمع الجملة" color={colors.sky} onPress={() => speak.speakArabic(sen)} />}
            </View>
          ))}
          {!independent && <PrimaryButton label="🔊 اسمع القصة كاملة" color={colors.orange} onPress={() => speak.speakArabic(open.sentences.join(' '))} />}
        </Card>
        {question ? (
          <Card>
            <Text style={{ fontSize: 14 * scale, color: colors.muted }}>سؤال {qIdx + 1} من {open.questions.length}{independent ? ' — قراءة مستقلة ⭐' : ''}</Text>
            <Text style={{ fontSize: 19 * scale, fontWeight: '800', color: colors.text }}>{question.promptAr}</Text>
            {question.type === 'order-events' && question.orderAnswer ? (
              <>
                <Text style={{ fontSize: 16 * scale, color: colors.violet, textAlign: 'center' }}>{order.map((e, i) => `${i + 1}. ${e}`).join('\n') || 'اضغط الأحداث بالترتيب الصحيح'}</Text>
                <View style={s.col}>
                  {shuffledEvents.map((e) => (
                    <ChoiceButton key={e} label={e} state={order.includes(e) ? 'disabled' : 'idle'} onPress={() => setOrder([...order, e])} />
                  ))}
                </View>
                <View style={s.row}>
                  <PrimaryButton label="امسح الترتيب" color={colors.orange} onPress={() => { setOrder([]); setOrderChecked(null); }} />
                  <PrimaryButton label="تحقق" color={colors.green} onPress={checkOrder} />
                </View>
                {orderChecked !== null && (
                  <>
                    <Celebration show={orderChecked} />
                    <Text style={{ fontSize: 16 * scale, fontWeight: '800', color: colors.text, textAlign: 'center' }}>{orderChecked ? '🎉 رتّبت الأحداث صح!' : '💪 اقرأ القصة مرة أخرى وحاول من جديد'}</Text>
                    <PrimaryButton label="السؤال التالي" onPress={nextQuestion} />
                  </>
                )}
              </>
            ) : (
              <>
                <View style={s.col}>
                  {question.options.map((o) => (
                    <ChoiceButton key={o} label={o} state={picked === o ? (o === question.answer ? 'correct' : 'wrong') : picked && o === question.answer ? 'correct' : 'idle'} onPress={() => answer(o)} />
                  ))}
                </View>
                {picked && (
                  <>
                    <Celebration show={picked === question.answer} />
                    <Text style={{ fontSize: 16 * scale, fontWeight: '800', color: colors.text, textAlign: 'center' }}>{picked === question.answer ? '🎉 فهمت القصة يا بطل!' : '💪 اقرأ القصة مرة أخرى'}</Text>
                    <PrimaryButton label="السؤال التالي" color={colors.green} onPress={nextQuestion} />
                  </>
                )}
              </>
            )}
          </Card>
        ) : (
          <Card>
            <Celebration show />
            <Text style={{ fontSize: 19 * scale, fontWeight: '800', color: colors.text, textAlign: 'center' }}>أنهيت القصة! نتيجتك {score} من {open.questions.length} 🎉</Text>
            <PrimaryButton label="قصص أخرى" onPress={closeStory} />
          </Card>
        )}
      </ScrollView>
    );
  }
  return (
    <ScrollView contentContainerStyle={s.wrap}>
      <ScreenHeader title="📖 قصص القراءة" instructionAr="اختر قصة واقرأها وافهمها" theme={WORLD_THEMES.stories} />
      <Card>
        <Text style={{ fontSize: 17 * scale, fontWeight: '800', color: colors.text }}>📈 هل تقرأ بسرعة ودقة؟</Text>
        <Text style={{ fontSize: 14 * scale, color: colors.muted }}>قياس طلاقة بملاحظة ولي الأمر على نصوص جديدة.</Text>
        <PrimaryButton label="قياس الطلاقة مع ولي الأمر" color={colors.orange} onPress={() => router.push('/arabic/fluency' as never)} />
      </Card>
      <View style={s.row}>
        {[1, 2, 3].map((l) => (
          <ChoiceButton key={l} label={`المستوى ${l}`} state={level === l ? 'selected' : 'idle'} onPress={() => setLevel(l)} />
        ))}
      </View>
      <Text style={{ fontSize: 14 * scale, color: colors.muted }}>المستوى الأول بتشكيل كامل وجمل قصيرة، وتطول الجمل تدريجيًا في المستويات التالية.</Text>
      {stories.filter((st) => st.level === level).map((st) => (
        <Card key={st.id}>
          <Text style={{ fontSize: 19 * scale, fontWeight: '800', color: colors.text }}>{st.emoji} {st.title}</Text>
          <Text style={{ fontSize: 14 * scale, color: colors.muted }}>{st.sentences.length} جمل — {st.questions.length} أسئلة</Text>
          <PrimaryButton label="اقرأ القصة" onPress={() => { void recordActivityType('story'); setOpen(st); setQIdx(0); setPicked(null); setOrder([]); setOrderChecked(null); setScore(0); }} />
        </Card>
      ))}
    </ScrollView>
  );
}
const s = StyleSheet.create({
  wrap: { padding: spacing.lg, gap: spacing.md, backgroundColor: colors.bg, flexGrow: 1 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, justifyContent: 'center' },
  col: { gap: spacing.sm },
});
