import { useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import { router } from 'expo-router';
import { content } from '../src/content';
import { colors, spacing } from '../src/theme/colors';
import { ScreenHeader, ChoiceButton, ConfirmExit, PrimaryButton, Card, BidiText } from '../src/components/ui';
import { useTextScale, useSpeak } from '../src/components/hooks';
import { saveAssessment, savePlacementResult, addXp, evaluatePlacementWithRetry, recordIndependentTest, generateMathExercise, type PlacementAnswer } from '../src/components/engineAdapter';
import { skillsForDomain, skillTitle, similarDistractors, genSkillFor, ASSESSMENT_BANDS } from '../src/components/contentAdapter';
import { useHeavyContent, type HeavyContent } from '../src/components/useHeavy';
import Hero from '../src/components/Hero';

type Domain = 'arabic' | 'math' | 'english';
const DOMAIN_LABELS: Record<Domain, string> = { arabic: '🔤 العربية', math: '🔢 الرياضيات', english: '🌍 الإنجليزية' };
interface Q { skillId: string; promptAr: string; options: string[]; answer: string; audioText?: string; audioEnglish?: boolean; visual?: string }

function questionsForBand(bandId: string, seedOffset = 0, heavy: HeavyContent | null = null): Q[] {
  const qs: Q[] = [];
  if (bandId === 'ar-letter-names') {
    [1, 6, 13, 21].map((x) => x + seedOffset).forEach((idx, n) => {
      const L = content.arabicLetters[idx % content.arabicLetters.length];
      const others = [...similarDistractors(L.letter), ...content.arabicLetters.filter((x) => x.id !== L.id).slice(n, n + 3).map((x) => x.letter)];
      qs.push({ skillId: bandId, promptAr: `اختر حرف ${L.name}`, options: [...new Set([L.letter, ...others])].slice(0, 4), answer: L.letter, audioText: L.name });
    });
  } else if (bandId === 'ar-short-vowels') {
    content.harakat.slice(0, 3).forEach((h) => { const ex = h.exercises[0]; if (ex) qs.push({ skillId: bandId, promptAr: ex.prompt, options: ex.options, answer: ex.answer }); });
  } else if (bandId === 'ar-blending') {
    (heavy?.getArabicPhonicsStages() ?? []).filter((st) => st.skillId === 'ar-blending').forEach((st) => st.drills.slice(0, 3).forEach((d) => qs.push({ skillId: bandId, promptAr: d.promptAr, options: d.options, answer: d.answer, audioText: d.audioText })));
  } else if (bandId === 'ar-words-easy') {
    (heavy?.getArabicWords() ?? []).filter((w) => w.level === 1).slice(0, 3).forEach((w, i) => {
      const others = (heavy?.getArabicWords() ?? []).filter((x) => x.id !== w.id).slice(i, i + 3).map((x) => x.emoji);
      qs.push({ skillId: bandId, promptAr: `اقرأ الكلمة واختر صورتها: ${w.word}`, options: [w.emoji, ...others], answer: w.emoji });
    });
  } else if (bandId === 'ar-stories-l1') {
    (heavy?.getStories() ?? []).slice(0, 3).forEach((st) => { const q = st.questions[0]; qs.push({ skillId: bandId, promptAr: `${st.sentences.join(' ')} — ${q.promptAr}`, options: q.options, answer: q.answer }); });
  } else if (bandId === 'ar-dictation') {
    (heavy?.getArabicWords() ?? []).filter((w) => w.level === 1).slice(3, 6).forEach((w, i) => {
      const others = (heavy?.getArabicWords() ?? []).filter((x) => x.id !== w.id).slice(i, i + 3).map((x) => x.word);
      qs.push({ skillId: bandId, promptAr: 'اسمع الكلمة واختر كتابتها الصحيحة', options: [w.word, ...others], answer: w.word, audioText: w.word });
    });
  } else if (bandId.startsWith('math-')) {
    for (let i = 0; i < 3; i++) {
      const ex = generateMathExercise(genSkillFor(bandId), 1, 40 + seedOffset + i * 17 + bandId.length);
      qs.push({ skillId: bandId, promptAr: ex.prompt, options: ex.options.map(String), answer: String(ex.answer), visual: ex.visual });
    }
  } else if (bandId === 'en-letter-names') {
    [0, 4, 12].map((x) => (x + seedOffset) % 26).forEach((idx, n) => {
      const E = content.englishLetters[idx];
      const others = content.englishLetters.filter((x) => x.id !== E.id).slice(n, n + 3).map((x) => x.upper);
      qs.push({ skillId: bandId, promptAr: `Which letter is ${E.upper}?`, options: [E.upper, ...others], answer: E.upper, audioText: E.upper, audioEnglish: true });
    });
  } else if (bandId === 'en-cvc') {
    (heavy?.getEnglishPhonics().stages ?? []).filter((st) => st.skillId === 'en-cvc').forEach((st) => st.drills.slice(0, 3).forEach((d) => qs.push({ skillId: bandId, promptAr: d.promptAr, options: d.options, answer: d.answer, audioText: d.audioText, audioEnglish: true })));
  } else if (bandId === 'en-vocab') {
    (heavy?.getEnglishTopics() ?? []).slice(0, 3).forEach((t) => { const it = t.items[0]; if (it) qs.push({ skillId: bandId, promptAr: `What does "${it.word}" mean?`, options: [it.arabic, ...t.items.slice(1, 4).map((x) => x.arabic)], answer: it.arabic, audioText: it.word, audioEnglish: true }); });
  } else if (bandId === 'en-reading-sentences') {
    qs.push({ skillId: bandId, promptAr: 'The cat drinks milk. — ماذا تشرب القطة؟', options: ['milk', 'water', 'tea'], answer: 'milk' });
    qs.push({ skillId: bandId, promptAr: 'I go to school by bus. — كيف أذهب إلى المدرسة؟', options: ['by bus', 'by car', 'on foot'], answer: 'by bus' });
    qs.push({ skillId: bandId, promptAr: 'She is my friend. — من هي؟', options: ['صديقتي', 'أمي', 'معلمتي'], answer: 'صديقتي' });
  } else if (bandId === 'en-writing') {
    qs.push({ skillId: bandId, promptAr: 'اختر الحرف الناقص: _at تعني قطة', options: ['C', 'B', 'S', 'D'], answer: 'C' });
    qs.push({ skillId: bandId, promptAr: 'اختر الحرف الناقص: _un تعني شمس', options: ['S', 'B', 'M', 'R'], answer: 'S' });
    qs.push({ skillId: bandId, promptAr: 'رتّب الجملة: hero / am / I', options: ['I am hero', 'hero I am', 'am hero I'], answer: 'I am hero' });
  }
  return qs.slice(0, 4);
}

export default function Assessment() {
  const heavy = useHeavyContent();
  const scale = useTextScale();
  const speak = useSpeak();
  const [domain, setDomain] = useState<Domain>('arabic');
  const [bandIdx, setBandIdx] = useState(0);
  const [qIdx, setQIdx] = useState(0);
  const [consecFails, setConsecFails] = useState(0);
  const [answers, setAnswers] = useState<Record<Domain, PlacementAnswer[]>>({ arabic: [], math: [], english: [] });
  const [results, setResults] = useState<Partial<Record<Domain, string>>>({});
  const [confirmExit, setConfirmExit] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const [pendingRetry, setPendingRetry] = useState<{ domain: Domain; skillId: string; answers: PlacementAnswer[] } | null>(null);
  const [retried, setRetried] = useState<Record<string, boolean>>({});
  const [retrySeed, setRetrySeed] = useState(0);
  const bands = ASSESSMENT_BANDS[domain];
  const bandId = bands[bandIdx];
  const bandQuestions = useMemo(() => (bandId ? questionsForBand(bandId, retrySeed, heavy) : []), [bandId, retrySeed, heavy]);
  const q = bandQuestions[qIdx];
  const started = answers.arabic.length + answers.math.length + answers.english.length > 0;
  const allDone = results.arabic !== undefined && results.math !== undefined && results.english !== undefined;

  async function finishDomain(d: Domain, finalAnswers: PlacementAnswer[], force = false): Promise<boolean> {
    const order = skillsForDomain(d).map((x) => x.id);
    const res = evaluatePlacementWithRetry(d, finalAnswers, order);
    // One distracted miss must never label the child: offer a gentle retry.
    if (!force && res.outcome === 'retry-recommended') {
      const skillId = res.retryRecommended.find((id) => ASSESSMENT_BANDS[d].includes(id) && !retried[`${d}:${id}`]);
      if (skillId) { setPendingRetry({ domain: d, skillId, answers: finalAnswers }); return false; }
    }
    const startId = res.startSkillId ?? order[order.length - 1];
    await saveAssessment(d, startId);
    await savePlacementResult(res);
    for (const p of res.perSkill) {
      if (p.passed) await recordIndependentTest(p.skillId, p.score, p.total);
    }
    setResults((prev) => ({ ...prev, [d]: startId }));
    return true;
  }
  function acceptRetry() {
    if (!pendingRetry) return;
    const { domain: d, skillId, answers: saved } = pendingRetry;
    setRetried((prev) => ({ ...prev, [`${d}:${skillId}`]: true }));
    setAnswers((prev) => ({ ...prev, [d]: saved.filter((a) => a.skillId !== skillId) }));
    setDomain(d);
    setBandIdx(Math.max(0, ASSESSMENT_BANDS[d].indexOf(skillId)));
    setQIdx(0); setConsecFails(0); setPicked(null); setRetrySeed(100);
    setPendingRetry(null);
  }
  async function declineRetry() {
    if (!pendingRetry) return;
    const { domain: d, answers: saved } = pendingRetry;
    setPendingRetry(null);
    await finishDomain(d, saved, true);
    if (d === 'arabic') setDomain('math');
    else if (d === 'math') setDomain('english');
    else await addXp(20);
    setBandIdx(0); setQIdx(0); setConsecFails(0); setPicked(null); setRetrySeed(0);
  }
  async function advanceDomain(finalAnswers: PlacementAnswer[]) {
    const placed = await finishDomain(domain, finalAnswers);
    if (!placed) return; // retry interstitial is showing
    if (domain === 'arabic') setDomain('math');
    else if (domain === 'math') setDomain('english');
    else await addXp(20);
    setBandIdx(0); setQIdx(0); setConsecFails(0); setPicked(null); setRetrySeed(0);
  }
  async function answer(value: string) {
    if (!q || picked) return;
    const correct = value === q.answer;
    setPicked(value);
    const nextAnswers = [...answers[domain], { skillId: q.skillId, correct }];
    setAnswers((prev) => ({ ...prev, [domain]: nextAnswers }));
    const fails = correct ? 0 : consecFails + 1;
    setConsecFails(fails);
    setTimeout(async () => {
      setPicked(null);
      const bandDone = qIdx + 1 >= bandQuestions.length || fails >= 2;
      if (!bandDone) { setQIdx(qIdx + 1); return; }
      if (fails >= 2 || bandIdx + 1 >= bands.length) { await advanceDomain(nextAnswers); return; }
      setBandIdx(bandIdx + 1); setQIdx(0); setConsecFails(0);
    }, 700);
  }
  async function skipDomain() {
    const first = skillsForDomain(domain)[0];
    await saveAssessment(domain, first.id);
    setResults((prev) => ({ ...prev, [domain]: first.id }));
    if (domain === 'arabic') setDomain('math'); else if (domain === 'math') setDomain('english');
    setBandIdx(0); setQIdx(0); setConsecFails(0); setPicked(null);
  }

  if (pendingRetry) {
    if (!heavy) return (<View style={s.wrap}><ScreenHeader title="🎯 تحديد المستوى" instructionAr="جاري التحميل…" /></View>);
  return (
      <ScrollView contentContainerStyle={s.wrap}>
        <ScreenHeader title="🎯 اختبار المستوى" instructionAr="أجب بهدوء، لا خوف من الخطأ" />
        <Hero mood="encourage" size={80} />
        <Card>
          <Text style={{ fontSize: 22 * scale, fontWeight: '800', color: colors.text, textAlign: 'center' }}>يبدو أنك تشتتّ قليلًا، حاول مرة أخرى 🌿</Text>
          <Text style={{ fontSize: 16 * scale, color: colors.text, textAlign: 'center' }}>كنت قريبًا جدًا في «{skillTitle(pendingRetry.skillId)}». سؤال واحد قد لا يقول الحقيقة، فلنجرّب من جديد بهدوء.</Text>
          <PrimaryButton label="حاول مرة أخرى" color={colors.green} onPress={acceptRetry} />
          <PrimaryButton label="تابع كما أنا" color={colors.orange} onPress={declineRetry} />
        </Card>
      </ScrollView>
    );
  }
  if (allDone) {
    return (
      <ScrollView contentContainerStyle={s.wrap}>
        <Hero mood="celebrate" size={90} />
        <Text style={{ fontSize: 26 * scale, fontWeight: '800', color: colors.text, textAlign: 'center' }}>أحسنت يا بطل! عرفنا من أين نبدأ 🎉</Text>
        <Card>
          {(['arabic', 'math', 'english'] as Domain[]).map((d) => (
            <Text key={d} style={{ fontSize: 17 * scale, color: colors.text }}>{DOMAIN_LABELS[d]}: سنبدأ من «{skillTitle(results[d] ?? '')}»</Text>
          ))}
          <Text style={{ fontSize: 15 * scale, color: colors.muted }}>كل بطل يبدأ من مكانه الصحيح، وسنتقدم خطوة خطوة معًا.</Text>
        </Card>
        <PrimaryButton label="ابدأ المغامرة" onPress={() => router.replace('/home')} />
      </ScrollView>
    );
  }
  return (
    <ScrollView contentContainerStyle={s.wrap}>
      <ScreenHeader title="🎯 اختبار المستوى" instructionAr="أجب بهدوء، لا خوف من الخطأ" onBack={() => (started ? setConfirmExit(true) : router.back())} />
      <Hero mood="encourage" size={64} />
      <View style={s.row}>
        {(['arabic', 'math', 'english'] as Domain[]).map((d) => (
          <Text key={d} style={{ fontSize: 15 * scale, fontWeight: d === domain ? '800' : '400', color: d === domain ? colors.violet : colors.muted }}>
            {results[d] ? '✓ ' : ''}{DOMAIN_LABELS[d]}
          </Text>
        ))}
      </View>
      {bandId && <Text style={{ fontSize: 15 * scale, color: colors.muted }}>نستكشف الآن: {skillTitle(bandId)} — السؤال {qIdx + 1} من {bandQuestions.length}</Text>}
      {q && (
        <Card>
          {q.visual ? <Text style={{ fontSize: 24 * scale, textAlign: 'center' }}>{q.visual}</Text> : null}
          <BidiText style={{ fontSize: 22 * scale, fontWeight: '800', color: colors.text, textAlign: 'center' }}>{q.promptAr}</BidiText>
          <PrimaryButton label="🔊 اسمع السؤال" color={colors.sky} onPress={() => (q.audioEnglish ? speak.speakEnglish(q.audioText ?? q.promptAr) : speak.speakArabic(q.audioText ?? q.promptAr))} />
          <View style={s.row}>
            {q.options.map((o) => (
              <ChoiceButton key={o} label={o} big state={picked === o ? (o === q.answer ? 'correct' : 'wrong') : 'idle'} onPress={() => answer(o)} />
            ))}
          </View>
          {picked && <Text style={{ fontSize: 17 * scale, fontWeight: '800', color: colors.text, textAlign: 'center' }}>{picked === q.answer ? '🎉 صحيح!' : '💪 لا بأس، نتابع'}</Text>}
        </Card>
      )}
      <PrimaryButton label={`تخطي ${DOMAIN_LABELS[domain]} والبدء من الأول`} color={colors.orange} onPress={skipDomain} />
      <ConfirmExit visible={confirmExit} onStay={() => setConfirmExit(false)} onExit={() => { setConfirmExit(false); router.back(); }} messageAr="هل تريد الخروج من اختبار المستوى؟ إجاباتك حتى الآن محفوظة." />
    </ScrollView>
  );
}
const s = StyleSheet.create({
  wrap: { padding: spacing.lg, gap: spacing.md, backgroundColor: colors.bg, flexGrow: 1, alignItems: 'center' },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, justifyContent: 'center' },
});
