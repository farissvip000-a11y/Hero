// Human-observed fluency measurement UI (round 2). A parent watches the
// child read aloud, taps words to mark errors, and the app computes
// WCPM, accuracy and comprehension SEPARATELY via the fluency engine.
// The app never claims to score speech automatically.
//
// Re-audit M-D: this observer is a PARENT tool. It renders only behind
// ParentPinGate, and every saved record's `observedBy` is derived from
// the live parent PIN session (session.observedBy()) — never a
// hardcoded 'parent' a child could stamp on a self-made measurement.
// If the session relocks before saving, nothing is recorded.
import { useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { colors, radii, spacing, MIN_TOUCH } from '../theme/colors';
import { ChoiceButton, PrimaryButton, Card } from './ui';
import { useTextScale, useSpeak } from './hooks';
import {
  computeFluency, saveFluencyRecord, scheduleDelayedTests, recordAttempt, computeReward, grantReward,
  type FluencyErrors, type FluencyRecord, type ReadingLanguage, type ReadingMode,
} from './engineAdapter';
import Celebration from './Celebration';
import ParentPinGate from './ParentPinGate';
import { useParentSession } from './ParentSession';

export type WordMark = 'correct' | 'omission' | 'substitution' | 'misread' | 'selfCorrected';
const MARK_CYCLE: WordMark[] = ['correct', 'omission', 'substitution', 'misread', 'selfCorrected'];
export const MARK_LABELS_AR: Record<WordMark, string> = {
  correct: 'صحيحة', omission: 'محذوفة', substitution: 'مستبدلة', misread: 'مقروءة خطأ', selfCorrected: 'صحّحها بنفسه',
};
const MARK_COLORS: Record<WordMark, string> = {
  correct: colors.card, omission: '#FDE68A', substitution: '#FDBA74', misread: '#FCA5A5', selfCorrected: '#BBF7D0',
};

export interface FluencyQuestionItem { id: string; promptAr: string; options: string[]; answer: string }

export interface FluencyObserverProps {
  language: ReadingLanguage;
  level: 1 | 2 | 3;
  textId: string;
  title: string;
  words: string[];
  questions: FluencyQuestionItem[];
  audioText: string;
  audioSentences?: string[];
  skillId: string;
  onClose: () => void;
}

/**
 * Parent-gated entry (M-D): the measurement itself — timer, word
 * marking, saving — exists only inside an unlocked parent PIN
 * session. A child reaching /arabic/fluency or /english/reading sees
 * the PIN gate here, not a recordable observer.
 */
export function FluencyObserver(props: FluencyObserverProps) {
  return (
    <ParentPinGate title="📈 قياس الطلاقة — لولي الأمر">
      <FluencyObserverInner {...props} />
    </ParentPinGate>
  );
}

function FluencyObserverInner({ language, level, textId, title, words, questions, audioText, audioSentences, skillId, onClose }: FluencyObserverProps) {
  const session = useParentSession();
  const scale = useTextScale();
  const speak = useSpeak();
  const [mode, setMode] = useState<ReadingMode>('independent');
  const [marks, setMarks] = useState<WordMark[]>(() => words.map(() => 'correct'));
  const [running, setRunning] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const startedAt = useRef<number | null>(null);
  const [phase, setPhase] = useState<'read' | 'questions' | 'result'>('read');
  const [qIdx, setQIdx] = useState(0);
  const [qPicked, setQPicked] = useState<string | null>(null);
  const [compCorrect, setCompCorrect] = useState(0);
  const [saved, setSaved] = useState<FluencyRecord | null>(null);
  const [scheduled, setScheduled] = useState(false);
  const [saveBlocked, setSaveBlocked] = useState('');

  useEffect(() => { setMarks(words.map(() => 'correct')); }, [words]);
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => {
      if (startedAt.current) setElapsed(Math.max(0, Math.round((Date.now() - startedAt.current) / 1000)));
    }, 250);
    return () => clearInterval(t);
  }, [running]);

  const errors: FluencyErrors = useMemo(() => ({
    omission: marks.filter((m) => m === 'omission').length,
    substitution: marks.filter((m) => m === 'substitution').length,
    misread: marks.filter((m) => m === 'misread').length,
    selfCorrected: marks.filter((m) => m === 'selfCorrected').length,
  }), [marks]);
  const correctWords = mode === 'listening' ? 0 : words.length - errors.omission - errors.substitution - errors.misread;
  const question = questions[qIdx];

  function toggleTimer() {
    if (running) { setRunning(false); return; }
    startedAt.current = Date.now() - elapsed * 1000;
    setRunning(true);
  }
  function cycleMark(i: number) {
    setMarks((prev) => prev.map((m, idx) => (idx === i ? MARK_CYCLE[(MARK_CYCLE.indexOf(m) + 1) % MARK_CYCLE.length] : m)));
  }
  async function finishReading() {
    setRunning(false);
    if (questions.length) { setPhase('questions'); return; }
    await save(0);
  }
  async function answerQuestion(v: string) {
    if (!question || qPicked) return;
    setQPicked(v);
    const ok = v === question.answer;
    const nextCorrect = compCorrect + (ok ? 1 : 0);
    setCompCorrect(nextCorrect);
    await recordAttempt(skillId, ok, { independent: mode === 'independent', hintLevel: mode === 'independent' ? 0 : 1, errorType: ok ? undefined : 'comprehension' });
    if (ok && mode === 'independent') { const r = computeReward({ base: 8, independent: true, hintLevel: 0 }); await grantReward(r); }
  }
  async function nextQuestion() {
    if (qIdx + 1 >= questions.length) { await save(compCorrect); return; }
    setQIdx(qIdx + 1); setQPicked(null);
  }
  async function save(comp: number) {
    // M-D: attribution comes from the live PIN session at save time.
    // A relocked session records nothing — no parent claim without a
    // parent session to back it.
    const observedBy = session.observedBy();
    if (!observedBy) {
      setSaveBlocked('أُقفلت جلسة ولي الأمر قبل الحفظ، فلم يُسجَّل القياس. افتح بالرقم السري ثم أعد القياس.');
      setPhase('read');
      return;
    }
    setSaveBlocked('');
    const seconds = Math.max(1, elapsed);
    const input = {
      language, level, textId,
      totalWords: words.length,
      correctWords,
      errors: mode === 'listening' ? { omission: 0, substitution: 0, misread: 0, selfCorrected: 0 } : errors,
      seconds,
      comprehensionCorrect: comp,
      comprehensionTotal: questions.length,
      mode,
      observedBy,
    };
    const preview = computeFluency(input);
    const record = await saveFluencyRecord(input);
    setSaved(record);
    if (preview.valid && mode === 'independent' && preview.accuracy >= 0.9 && preview.comprehension >= 0.8) {
      await scheduleDelayedTests(skillId, new Date().toISOString());
      setScheduled(true);
    }
    setPhase('result');
  }

  if (phase === 'result' && saved) {
    const r = saved.result;
    return (
      <Card>
        <Celebration show={r.valid} />
        <Text style={{ fontSize: 20 * scale, fontWeight: '800', color: colors.text, textAlign: 'center' }}>نتيجة قياس الطلاقة</Text>
        <Text style={{ fontSize: 13 * scale, color: colors.muted, textAlign: 'center' }}>قياس بملاحظة ولي الأمر — ليست درجة صوت تلقائية</Text>
        {mode !== 'listening' ? (
          <>
            <Text style={{ fontSize: 17 * scale, color: colors.text }}>⚡ السرعة: {Math.round(r.wcpm)} كلمة صحيحة في الدقيقة</Text>
            <Text style={{ fontSize: 17 * scale, color: colors.text }}>🎯 الدقة: {Math.round(r.accuracy * 100)}% ({saved.correctWords} من {saved.totalWords} كلمة)</Text>
          </>
        ) : (
          <Text style={{ fontSize: 17 * scale, color: colors.text }}>🎧 فهم الاستماع يُحفظ منفصلًا عن قياس القراءة</Text>
        )}
        <Text style={{ fontSize: 17 * scale, color: colors.text }}>🧠 الفهم: {Math.round(r.comprehension * 100)}% ({saved.comprehensionCorrect} من {saved.comprehensionTotal})</Text>
        <Text style={{ fontSize: 14 * scale, color: colors.muted }}>الوقت: {saved.seconds} ثانية — أخطاء: حذف {saved.errors.omission}، استبدال {saved.errors.substitution}، قراءة خطأ {saved.errors.misread}، تصحيح ذاتي {saved.errors.selfCorrected}</Text>
        {scheduled && <Text style={{ fontSize: 14 * scale, color: colors.success }}>📅 سنعيد القياس بعد 7 أيام للتأكد من الثبات</Text>}
        {!r.valid && <Text style={{ fontSize: 14 * scale, color: colors.danger }}>القياس غير مكتمل: تأكد من تشغيل المؤقت أثناء القراءة</Text>}
        <PrimaryButton label="عودة إلى النصوص" onPress={onClose} />
      </Card>
    );
  }

  if (phase === 'questions' && question) {
    return (
      <Card>
        <Text style={{ fontSize: 14 * scale, color: colors.muted }}>أسئلة الفهم — سؤال {qIdx + 1} من {questions.length}</Text>
        <Text style={{ fontSize: 19 * scale, fontWeight: '800', color: colors.text }}>{question.promptAr}</Text>
        <View style={s.col}>
          {question.options.map((o) => (
            <ChoiceButton key={o} label={o} state={qPicked === o ? (o === question.answer ? 'correct' : 'wrong') : qPicked && o === question.answer ? 'correct' : 'idle'} onPress={() => answerQuestion(o)} />
          ))}
        </View>
        {qPicked && (
          <>
            <Text style={{ fontSize: 16 * scale, fontWeight: '800', color: colors.text, textAlign: 'center' }}>{qPicked === question.answer ? '🎉 فهمت النص!' : '💪 ارجع إلى النص بعينك'}</Text>
            <PrimaryButton label={qIdx + 1 >= questions.length ? 'عرض النتيجة' : 'السؤال التالي'} color={colors.green} onPress={nextQuestion} />
          </>
        )}
      </Card>
    );
  }

  return (
    <Card>
      <Text style={{ fontSize: 18 * scale, fontWeight: '800', color: colors.text, textAlign: 'center' }}>{title}</Text>
      <Text style={{ fontSize: 13 * scale, color: colors.muted, textAlign: 'center' }}>قياس بملاحظة ولي الأمر: يقرأ الطفل بصوت عالٍ، وولي الأمر يضغط الكلمات الخاطئة</Text>
      {saveBlocked ? <Text accessibilityRole="alert" style={{ fontSize: 14 * scale, color: colors.danger, textAlign: 'center' }}>{saveBlocked}</Text> : null}
      <View style={s.row}>
        <ChoiceButton label="📖 قراءة مستقلة" state={mode === 'independent' ? 'selected' : 'idle'} onPress={() => setMode('independent')} />
        <ChoiceButton label="🤝 قراءة بمساعدة" state={mode === 'assisted' ? 'selected' : 'idle'} onPress={() => setMode('assisted')} />
        <ChoiceButton label="🎧 استماع" state={mode === 'listening' ? 'selected' : 'idle'} onPress={() => setMode('listening')} />
      </View>
      {mode !== 'independent' && (
        <PrimaryButton label="🔊 اسمع النص" color={colors.sky} onPress={() => (language === 'english' ? speak.speakEnglish(audioText) : speak.speakSequenceArabic(audioSentences && audioSentences.length ? audioSentences : [audioText]))} />
      )}
      <View style={s.row}>
        <PrimaryButton label={running ? '⏸ إيقاف المؤقت' : elapsed > 0 ? '▶ متابعة المؤقت' : '▶ بدء المؤقت'} color={running ? colors.orange : colors.green} onPress={toggleTimer} accessibilityHint="شغّل المؤقت عند بدء القراءة وأوقفه عند الانتهاء" />
        <Text style={{ fontSize: 20 * scale, fontWeight: '800', color: colors.text }} accessibilityLabel={`الوقت المنقضي ${elapsed} ثانية`}>⏱ {elapsed} ث</Text>
      </View>
      {mode !== 'listening' ? (
        <>
          <Text style={{ fontSize: 13 * scale, color: colors.muted, textAlign: 'center' }}>اضغط الكلمة لتغيير حالتها: صحيحة ← محذوفة ← مستبدلة ← خطأ ← صحّحها بنفسه</Text>
          <View style={s.words}>
            {words.map((w, i) => (
              <Pressable focusable key={`${w}-${i}`} accessibilityLabel={`كلمة ${w}: ${MARK_LABELS_AR[marks[i]]}`} accessibilityHint="اضغط لتغيير حالة الكلمة" accessibilityRole="button"
                style={[s.wordChip, { backgroundColor: MARK_COLORS[marks[i]] }]} onPress={() => cycleMark(i)}>
                <Text style={{ fontSize: 19 * scale, fontWeight: '700', color: colors.text }}>{w}</Text>
              </Pressable>
            ))}
          </View>
          <Text style={{ fontSize: 14 * scale, color: colors.text, textAlign: 'center' }}>كلمات صحيحة حتى الآن: {correctWords} من {words.length}</Text>
        </>
      ) : (
        <Text style={{ fontSize: 16 * scale, color: colors.text, textAlign: 'center', lineHeight: 26 * scale }}>{audioText}</Text>
      )}
      <PrimaryButton label={questions.length ? 'انتهت القراءة — أسئلة الفهم' : 'انتهت القراءة — النتيجة'} onPress={finishReading} accessibilityHint="ينقلك إلى أسئلة الفهم ثم النتيجة" />
      <PrimaryButton label="إلغاء القياس" color={colors.orange} onPress={onClose} />
    </Card>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, justifyContent: 'center', alignItems: 'center' },
  col: { gap: spacing.sm },
  words: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, justifyContent: 'center' },
  wordChip: { minHeight: MIN_TOUCH, borderRadius: radii.button, paddingHorizontal: 12, justifyContent: 'center', borderWidth: 1, borderColor: colors.border },
});
