import { useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import { colors, spacing, WORLD_THEMES } from '../../src/theme/colors';
import { ScreenHeader, ChoiceButton, PrimaryButton, Card } from '../../src/components/ui';
import { useTextScale, useSessionSettings } from '../../src/components/hooks';
import { FluencyObserver } from '../../src/components/FluencyObserver';
import {
  getFluencyHistory, getFluencyRecords, getDueDelayedTests, completeDelayedTest,
  buildUnseenDecodeSet, recordAttempt, recordActivityType, computeReward, grantReward,
  type FluencyRecord, type UnseenDecodeItem, type DelayedReadingRecord,
} from '../../src/components/engineAdapter';
import type { ArabicFluencyText } from '../../src/components/contentHeavy';
import { useHeavyContent } from '../../src/components/useHeavy';
import { content } from '../../src/content';
import Celebration from '../../src/components/Celebration';

const SKILL_FOR_LEVEL: Record<number, string> = { 1: 'ar-stories-l1', 2: 'ar-stories-l2', 3: 'ar-stories-l3' };

export default function ArabicFluency() {
  const scale = useTextScale();
  const session = useSessionSettings();
  const heavy = useHeavyContent();
  const levels = useMemo(() => heavy?.getArabicFluencyLevels() ?? [], [heavy]);
  const [level, setLevel] = useState<1 | 2 | 3>(1);
  const [open, setOpen] = useState<ArabicFluencyText | null>(null);
  const [diacritized, setDiacritized] = useState(true);
  const [history, setHistory] = useState<FluencyRecord[]>([]);
  const [readIds, setReadIds] = useState<Set<string>>(new Set());
  const [due, setDue] = useState<DelayedReadingRecord[]>([]);
  // unseen decoding mini-test
  const [decodeSet, setDecodeSet] = useState<UnseenDecodeItem[] | null>(null);
  const [decodeIdx, setDecodeIdx] = useState(0);
  const [decodeHelped, setDecodeHelped] = useState(false);
  const [decodeScore, setDecodeScore] = useState(0);
  const [decodeDone, setDecodeDone] = useState(false);
  const [seed, setSeed] = useState(11);

  async function refresh() {
    setHistory(await getFluencyHistory('arabic', level));
    const all = await getFluencyRecords('arabic');
    setReadIds(new Set(all.map((r) => r.textId)));
    setDue((await getDueDelayedTests()).filter((d) => d.skillId.startsWith('ar-')));
  }
  useEffect(() => { void recordActivityType('fluency'); void refresh(); }, [level]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setDiacritized(session.diacriticsDefault || level <= 2); }, [level, session.diacriticsDefault]);

  const texts = levels.find((l) => l.level === level)?.texts ?? [];
  const maxWcpm = Math.max(1, ...history.map((h) => h.result.wcpm));

  function startDecode() {
    const taught = heavy?.taughtSyllablesForLevel(level) ?? [];
    const known = (heavy?.getArabicWords() ?? []).map((w) => w.word);
    const set = buildUnseenDecodeSet(taught, known, seed * 31 + level, 6);
    setDecodeSet(set); setDecodeIdx(0); setDecodeHelped(false); setDecodeScore(0); setDecodeDone(false);
  }
  async function markDecode(readOk: boolean) {
    if (!decodeSet) return;
    const independent = readOk && !decodeHelped;
    await recordAttempt('ar-blending', readOk, { independent, hintLevel: decodeHelped ? 2 : 0, errorType: readOk ? undefined : 'blending' });
    if (readOk) { setDecodeScore(decodeScore + 1); const r = computeReward({ base: 10, independent, hintLevel: decodeHelped ? 2 : 0 }); await grantReward(r); }
    if (decodeIdx + 1 >= decodeSet.length) setDecodeDone(true);
    else { setDecodeIdx(decodeIdx + 1); setDecodeHelped(false); }
  }
  const decodeItem = decodeSet?.[decodeIdx];

  if (open) {
    const sentences = diacritized ? open.sentencesDiacritized : open.sentencesPlain;
    const words = sentences.join(' ').split(/\s+/).filter(Boolean);
    return (
      <ScrollView contentContainerStyle={s.wrap}>
        <ScreenHeader title="📈 قياس الطلاقة" instructionAr="يقرأ الطفل، وولي الأمر يلاحظ ويسجّل" onBack={() => { setOpen(null); void refresh(); }} />
        <View style={s.row}>
          <ChoiceButton label={diacritized ? 'التشكيل: ظاهر ✓' : 'التشكيل: مخفي'} state={diacritized ? 'selected' : 'idle'} onPress={() => setDiacritized(!diacritized)} />
        </View>
        {open.newWords.length > 0 && <Text style={{ fontSize: 14 * scale, color: colors.muted }}>كلمات جديدة في النص: {open.newWords.join('، ')}</Text>}
        <FluencyObserver
          language="arabic" level={level} textId={open.id} title={open.titleAr}
          words={words} questions={open.questions} audioText={open.sentencesPlain.join(' ')}
          skillId={SKILL_FOR_LEVEL[level]}
          onClose={() => { setOpen(null); void refresh(); }}
        />
      </ScrollView>
    );
  }

  return (
    <ScrollView contentContainerStyle={s.wrap}>
      <ScreenHeader title="📈 طلاقة القراءة" instructionAr="نصوص جديدة لقياس السرعة والدقة والفهم" theme={WORLD_THEMES.arabic} />
      <View style={s.row}>
        {([1, 2, 3] as const).map((l) => (
          <ChoiceButton key={l} label={`المستوى ${l}`} state={level === l ? 'selected' : 'idle'} onPress={() => setLevel(l)} />
        ))}
      </View>

      {due.length > 0 && (
        <Card>
          <Text style={{ fontSize: 17 * scale, fontWeight: '800', color: colors.text }}>📅 إعادة قياس مستحقة</Text>
          <Text style={{ fontSize: 14 * scale, color: colors.muted }}>حان وقت التأكد من ثبات القراءة بعد {due[0].stage} أيام. اختر نصًا جديدًا من المستوى نفسه وقِس من جديد.</Text>
          <PrimaryButton label="أنهيت إعادة القياس" color={colors.green} onPress={async () => { await completeDelayedTest(due[0].skillId, due[0].stage, true); await refresh(); }} />
        </Card>
      )}

      {texts.map((t) => (
        <Card key={t.id}>
          <Text style={{ fontSize: 19 * scale, fontWeight: '800', color: colors.text }}>{t.titleAr}</Text>
          <Text style={{ fontSize: 14 * scale, color: colors.muted }}>{t.wordCount} كلمة — {readIds.has(t.id) ? 'قرأته من قبل (إعادة قراءة)' : 'نص جديد لم تقرأه'}</Text>
          <PrimaryButton label={readIds.has(t.id) ? 'قياس إعادة القراءة' : 'ابدأ القياس'} onPress={() => setOpen(t)} accessibilityHint="يفتح قياس الطلاقة بملاحظة ولي الأمر" />
        </Card>
      ))}

      <Card>
        <Text style={{ fontSize: 18 * scale, fontWeight: '800', color: colors.text }}>🔤 كلمات جديدة لم تحفظها</Text>
        <Text style={{ fontSize: 14 * scale, color: colors.muted }}>كلمات مبنية من مقاطع تعلّمتها فقط، لنتأكد أنك تفك الرموز بنفسك.</Text>
        {!decodeSet && <PrimaryButton label="ابدأ اختبار الكلمات الجديدة" color={colors.orange} onPress={startDecode} />}
        {decodeSet && !decodeDone && decodeItem && (
          <>
            <Text style={{ fontSize: 14 * scale, color: colors.muted }}>كلمة {decodeIdx + 1} من {decodeSet.length}</Text>
            <Text style={{ fontSize: 40 * scale, fontWeight: '900', color: colors.violet, textAlign: 'center' }}>{decodeItem.word}</Text>
            {decodeHelped && <Text style={{ fontSize: 18 * scale, color: colors.text, textAlign: 'center' }}>المقاطع: {decodeItem.syllables.join(' - ')}</Text>}
            <View style={s.row}>
              <PrimaryButton label="قرأتها صح ✓" color={colors.green} onPress={() => markDecode(true)} />
              {!decodeHelped && <PrimaryButton label="ساعدني بالمقاطع" color={colors.sky} onPress={() => setDecodeHelped(true)} />}
              <PrimaryButton label="لم أستطع بعد" color={colors.orange} onPress={() => markDecode(false)} />
            </View>
          </>
        )}
        {decodeDone && decodeSet && (
          <>
            <Celebration show={decodeScore >= 4} />
            <Text style={{ fontSize: 17 * scale, fontWeight: '800', color: colors.text, textAlign: 'center' }}>قرأت {decodeScore} من {decodeSet.length} كلمات جديدة 🎉</Text>
            <PrimaryButton label="كلمات جديدة أخرى" color={colors.green} onPress={() => { setSeed(seed + 7); startDecode(); }} />
          </>
        )}
      </Card>

      {history.length > 0 && (
        <Card>
          <Text style={{ fontSize: 18 * scale, fontWeight: '800', color: colors.text }}>📊 تقدّمك في المستوى {level}</Text>
          <View style={s.bars} accessibilityLabel={`رسم سرعة القراءة عبر ${history.length} قياس`}>
            {history.slice(-10).map((h) => (
              <View key={h.at} style={s.barCol}>
                <View style={[s.bar, { height: 6 + (h.result.wcpm / maxWcpm) * 40, backgroundColor: h.result.accuracy >= 0.9 ? colors.success : colors.gentleWrong }]} />
                <Text style={{ fontSize: 9 * scale, color: colors.muted }}>{Math.round(h.result.wcpm)}</Text>
              </View>
            ))}
          </View>
          <Text style={{ fontSize: 14 * scale, color: colors.text }}>آخر قياس: {Math.round(history[history.length - 1].result.wcpm)} كلمة/دقيقة — دقة {Math.round(history[history.length - 1].result.accuracy * 100)}% — فهم {Math.round(history[history.length - 1].result.comprehension * 100)}%</Text>
        </Card>
      )}
    </ScrollView>
  );
}
const s = StyleSheet.create({
  wrap: { padding: spacing.lg, gap: spacing.md, backgroundColor: colors.bg, flexGrow: 1 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, justifyContent: 'center' },
  bars: { flexDirection: 'row', alignItems: 'flex-end', gap: 4, height: 64 },
  barCol: { alignItems: 'center', gap: 2, flex: 1 },
  bar: { width: '70%', borderRadius: 4 },
});
