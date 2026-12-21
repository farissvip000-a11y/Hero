// Recovery lesson runner (PRODUCT_SPEC_01 §2): teach (4 steps) →
// practice (6 activities, scaffold ladder) → Test A (10 questions).
// Failure routes to focused remediation, never an instant retest.
// Progress saves at every step; resume picks up mid-lesson. Audio only
// via the build-flag gate (trial builds admit machine-verified clips,
// labeled; final builds approved-only); one lesson-start notice when
// pending.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { colors, radii, spacing, WORLD_THEMES } from '../../../src/theme/colors';
import { useTextScale } from '../../../src/components/hooks';
import { PrimaryButton, isolate } from '../../../src/components/ui';
import { AudioGateButton, BasmalaAudioButton, LessonAudioNotice, playableKeys, quranAttributionAr, stepMachineVerifiedLabelAr, stepUsesMachineVerified, stepUsesMachineVerifiedQuran } from '../../../src/components/recovery/AudioGateButton';
import { RecoveryVisualView } from '../../../src/components/recovery/RecoveryVisual';
import { PracticeView } from '../../../src/components/recovery/PracticeView';
import { TestRunner } from '../../../src/components/recovery/TestRunner';
import { ReadToChildEntry } from '../../../src/components/recovery/ReadToChild';
import { HeroMascotV2 } from '../../../src/components/recovery/HeroMascotV2';
import { LessonCompleteSequence } from '../../../src/components/recovery/LessonCompleteSequence';
import { getRecoveryLesson, getRecoveryLessons, hintSeenIds, type LessonBankItem } from '../../../src/components/recovery/lessons';
import {
  APP_VERSION,
  buildRemediation,
  getSkillState,
  HERO_PIECES,
  isPieceUnlocked,
  loadRecoveryStore,
  recordPractice,
  recordTest,
  saveRecoveryStore,
  seenItemIds,
  selectTestItems,
  worldGrowthStage,
  type AnsweredItem,
  type HeroPiece,
  type LessonProgress,
  type RecordTestOutcome,
  type RecoveryStore,
} from '../../../src/recovery/progress';
import { emptyStore } from '../../../src/engine/recoveryProgress';

type Phase = 'loading' | 'teach' | 'practice' | 'test-a' | 'remediation-teach' | 'remediation-practice' | 'result';

export default function RecoveryLessonScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const scale = useTextScale();
  const lesson = id ? getRecoveryLesson(id) : undefined;

  const [store, setStore] = useState<RecoveryStore>(emptyStore());
  const [phase, setPhase] = useState<Phase>('loading');
  const [stepIndex, setStepIndex] = useState(0);
  const [testItems, setTestItems] = useState<LessonBankItem[]>([]);
  const [testRun, setTestRun] = useState(0);
  const [outcome, setOutcome] = useState<RecordTestOutcome | null>(null);
  const [newPiece, setNewPiece] = useState<HeroPiece | null>(null);
  const [growthGrew, setGrowthGrew] = useState(false);
  const [seqDone, setSeqDone] = useState(false);
  const [remedTeach, setRemedTeach] = useState<string[]>([]);
  const [remedPractice, setRemedPractice] = useState<string[]>([]);
  const loadedRef = useRef(false);
  const storeRef = useRef(store);
  storeRef.current = store;

  const stepInputs = useMemo(() => {
    if (!lesson) return [];
    return [
      ...lesson.steps.map((s) => ({ audioKeys: s.audioKeys, audioSource: s.audioSource, contentCategory: s.contentCategory, reciter: s.reciter })),
      ...lesson.practice.map((p) => ({ audioKeys: p.audioKey ? [p.audioKey] : [], audioSource: p.audioSource, contentCategory: p.contentCategory, reciter: p.reciter })),
    ];
  }, [lesson]);

  const anyAudioPending = useMemo(
    () => stepInputs.some((inp) => inp.audioKeys.length > 0 && playableKeys(inp).length < inp.audioKeys.length),
    [stepInputs],
  );

  // Machine-verified reciter playback (bypass rule): the lesson runs on
  // trial audio — labeled on screen, recorded honestly in test records.
  const usesMachineVerifiedQuran = useMemo(
    () => stepInputs.some((inp) => stepUsesMachineVerifiedQuran(inp)),
    [stepInputs],
  );
  // Any machine-verified playback (Quran reciter or non-Quran human
  // recordings, 2026-12-21 gate fix): drives the honest audioMode and
  // the trial banner on non-Quran lessons too.
  const usesMachineVerifiedAudio = useMemo(
    () => stepInputs.some((inp) => stepUsesMachineVerified(inp)),
    [stepInputs],
  );
  const machineVerifiedLabel = useMemo(
    () => stepInputs.map((inp) => stepMachineVerifiedLabelAr(inp)).find((l) => l) ?? null,
    [stepInputs],
  );
  const lessonReciter = useMemo(
    () => lesson?.steps.find((s) => s.reciter)?.reciter,
    [lesson],
  );

  useEffect(() => {
    if (!lesson || loadedRef.current) return;
    loadedRef.current = true;
    void (async () => {
      const s = await loadRecoveryStore();
      setStore(s);
      storeRef.current = s;
      const lp = s.lessonProgress[lesson.id];
      const st = getSkillState(s, lesson.skillId);
      if (lp && lp.phase !== 'done' && st.masteredAt === null) {
        // QA-012 resume guard: a stored index can never point past the
        // current phase length (e.g. after an unplayable item was dropped).
        const phaseLen =
          lp.phase === 'practice'
            ? lesson.practice.length
            : lp.phase === 'teach'
              ? lesson.steps.length
              : Math.max(lp.remediationTeachIds?.length ?? 0, lp.remediationPracticeIds?.length ?? 0, 1);
        setStepIndex(Math.min(Math.max(0, lp.stepIndex), Math.max(0, phaseLen - 1)));
        setRemedTeach(lp.remediationTeachIds ?? []);
        setRemedPractice(lp.remediationPracticeIds ?? []);
        setPhase(
          lp.phase === 'test-a'
            ? 'test-a'
            : lp.phase === 'remediation'
              ? 'remediation-teach'
              : lp.phase,
        );
        if (lp.phase === 'test-a') startTestA(s);
      } else {
        setPhase('teach');
        // Placement routing (G5): 'shortened' starts teach at step 3.
        setStepIndex(s.placementRoutes[lesson.skillId] === 'shortened' ? 2 : 0);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lesson]);

  if (!lesson) {
    return (
      <View style={s.center}>
        <Text style={{ fontSize: 20 * scale, fontWeight: '800', color: colors.text, textAlign: 'center' }}>
          هذا الدرس غير موجود
        </Text>
        <PrimaryButton label="العودة إلى الدروس" onPress={() => router.replace('/recovery')} />
      </View>
    );
  }

  const theme = WORLD_THEMES[lesson.subject];
  const skillState = getSkillState(store, lesson.skillId);

  async function persist(next: RecoveryStore, lp?: Partial<LessonProgress>) {
    if (lesson && lp) {
      const prev = next.lessonProgress[lesson.id] ?? {
        phase: 'teach' as const,
        stepIndex: 0,
        completedAt: null,
        remediationTeachIds: [],
        remediationPracticeIds: [],
      };
      next.lessonProgress[lesson.id] = { ...prev, ...lp };
    }
    setStore({ ...next });
    storeRef.current = next;
    await saveRecoveryStore(next);
  }

  function startTestA(fromStore: RecoveryStore) {
    if (!lesson) return;
    const st = getSkillState(fromStore, lesson.skillId);
    const items = selectTestItems(lesson.assessment.bank, lesson.assessment.total, {
      excludeIds: st.lastTestItemIds,
      seenIds: hintSeenIds(lesson, 'a', seenItemIds(fromStore, lesson.skillId)),
      seed: fromStore.testRecords.length + 1,
    });
    setTestItems(items);
    setTestRun((r) => r + 1);
    setPhase('test-a');
  }

  async function finishTestA(answers: AnsweredItem[]) {
    if (!lesson) return;
    const s = storeRef.current;
    const piecesBefore = new Set(HERO_PIECES.filter((p) => isPieceUnlocked(s, p)).map((p) => p.id));
    const stageBefore = worldGrowthStage(s);
    const result = recordTest(
      s,
      {
        skillId: lesson.skillId,
        kind: 'test-a',
        answers,
        passScore: lesson.assessment.passScore,
        bankVersion: lesson.assessment.bankVersion,
        audioMode: anyAudioPending ? 'visual-fallback' : usesMachineVerifiedAudio ? 'machine-verified-audio' : 'approved-audio',
        appVersion: APP_VERSION,
      },
      lesson.reward.stars,
    );
    setOutcome(result);
    setNewPiece(HERO_PIECES.find((p) => isPieceUnlocked(s, p) && !piecesBefore.has(p.id)) ?? null);
    setGrowthGrew(worldGrowthStage(s) > stageBefore);
    setSeqDone(false);
    if (result.unreliable) {
      await persist(s, { phase: 'test-a', stepIndex: 0 });
    } else if (result.passed) {
      await persist(s, { phase: 'done', stepIndex: 0, completedAt: new Date().toISOString() });
    } else {
      const plan = buildRemediation(
        lesson.practice.map((p) => ({ id: p.id, skillTag: p.skillTag, workedExampleStep: p.scaffold.workedExampleStep })),
        result.record.missedTags,
      );
      setRemedTeach(plan.teachStepIds);
      setRemedPractice(plan.practiceIds);
      await persist(s, {
        phase: 'remediation',
        stepIndex: 0,
        remediationTeachIds: plan.teachStepIds,
        remediationPracticeIds: plan.practiceIds,
      });
    }
    setPhase('result');
  }

  const teachStep = lesson.steps[Math.min(stepIndex, lesson.steps.length - 1)];
  const practiceItem = lesson.practice[Math.min(stepIndex, lesson.practice.length - 1)];
  const remedTeachStep = lesson.steps.find((t) => t.id === remedTeach[Math.min(stepIndex, Math.max(0, remedTeach.length - 1))]);
  const remedPracticeItem = lesson.practice.find((p) => p.id === remedPractice[Math.min(stepIndex, Math.max(0, remedPractice.length - 1))]);

  const totalDots =
    phase === 'teach'
      ? lesson.steps.length
      : phase === 'practice'
        ? lesson.practice.length
        : phase === 'remediation-teach'
          ? remedTeach.length
          : phase === 'remediation-practice'
            ? remedPractice.length
            : 0;

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content}>
      <View style={s.topRow}>
        <Pressable
          focusable
          accessibilityRole="button"
          accessibilityLabel="رجوع"
          style={s.backBtn}
          onPress={() => router.back()}
        >
          <Text style={{ fontSize: 17 * scale, fontWeight: '800', color: colors.violet }}>⬅️ رجوع</Text>
        </Pressable>
        <Text accessibilityRole="header" style={{ flex: 1, fontSize: 20 * scale, fontWeight: '900', color: colors.text, textAlign: 'center' }}>
          {lesson.titleAr}
        </Text>
        <View style={{ width: 72 }} />
      </View>

      {totalDots > 0 && (
        <View style={s.dots} accessibilityLabel={`الخطوة ${stepIndex + 1} من ${totalDots}`}>
          {Array.from({ length: totalDots }, (_, i) => (
            <View key={i} style={[s.dot, i < stepIndex ? s.dotDone : i === stepIndex ? s.dotNow : s.dotTodo]} />
          ))}
        </View>
      )}

      {phase === 'loading' && (
        <Text style={{ fontSize: 18 * scale, color: colors.muted, textAlign: 'center' }}>جاري تحميل الدرس…</Text>
      )}

      {(phase === 'teach' || phase === 'remediation-teach') && (teachStep || remedTeachStep) && (
        <>
          {phase === 'teach' && stepIndex === 0 && <LessonAudioNotice anyPending={anyAudioPending} />}
          {phase === 'teach' && stepIndex === 0 && usesMachineVerifiedQuran && lesson.trialLabelAr ? (
            <View style={s.trialBanner} accessibilityLabel={`${lesson.trialLabelAr}. ${quranAttributionAr(lessonReciter) ?? ''}`}>
              <Text style={{ fontSize: 15 * scale, fontWeight: '800', color: colors.text, textAlign: 'center' }}>
                🧪 {lesson.trialLabelAr}
              </Text>
              {lessonReciter ? (
                <Text style={{ fontSize: 13 * scale, color: colors.muted, textAlign: 'center' }}>
                  {quranAttributionAr(lessonReciter)}
                </Text>
              ) : null}
            </View>
          ) : phase === 'teach' && stepIndex === 0 && machineVerifiedLabel ? (
            <View style={s.trialBanner} accessibilityLabel={machineVerifiedLabel}>
              <Text style={{ fontSize: 15 * scale, fontWeight: '800', color: colors.text, textAlign: 'center' }}>
                🧪 {machineVerifiedLabel}
              </Text>
            </View>
          ) : null}
          {phase === 'remediation-teach' && (
            <Text style={{ fontSize: 16 * scale, fontWeight: '800', color: colors.sky, textAlign: 'center' }}>
              🌿 نراجع معًا خطوة مهمة ثم نتدرب قليلًا
            </Text>
          )}
          {(() => {
            const step = phase === 'teach' ? teachStep : remedTeachStep;
            if (!step) return null;
            return (
              <View style={s.card}>
                <Text accessibilityRole="header" style={{ fontSize: 24 * scale, fontWeight: '900', color: colors.text, textAlign: 'center' }}>
                  {step.titleAr}
                </Text>
                {step.basmalaAr ? (
                  <>
                    <Text style={{ fontSize: 22 * scale, fontWeight: '800', color: colors.text, textAlign: 'center' }}>
                      {step.basmalaAr}
                    </Text>
                    {step.basmalaAudioKey ? (
                      <BasmalaAudioButton
                        input={{
                          audioKeys: [step.basmalaAudioKey],
                          audioSource: step.audioSource,
                          contentCategory: step.contentCategory,
                          reciter: step.reciter,
                        }}
                      />
                    ) : null}
                  </>
                ) : null}
                {step.audioStatus === 'none' && (step.audioNoticeAr ?? lesson.audioNoticeAr) ? (
                  <Text style={{ fontSize: 15 * scale, fontWeight: '700', color: colors.muted, textAlign: 'center' }}>
                    🔇 {step.audioNoticeAr ?? lesson.audioNoticeAr}
                  </Text>
                ) : null}
                <RecoveryVisualView visual={step.visual} resetKey={`${lesson.id}-${phase}-${stepIndex}`} />
                <Text style={{ fontSize: 19 * scale, color: colors.text, lineHeight: 30 * scale, textAlign: 'center' }}>
                  {isolate(step.bodyAr)}
                </Text>
                <AudioGateButton
                  input={{
                    audioKeys: step.audioKeys,
                    audioSource: step.audioSource,
                    contentCategory: step.contentCategory,
                    reciter: step.reciter,
                    // quran-ayahs visual already lists the ayahs numbered — avoid showing the text twice
                    quranText: step.visual?.kind === 'quran-ayahs' ? undefined : step.quranText,
                    quranRef: step.quranRef,
                  }}
                />
                {step.contentCategory === 'quran' ? (
                  <Text style={{ fontSize: 12 * scale, color: colors.muted, textAlign: 'center' }}>
                    نص الآيات والبسملة: Tanzil العثماني ١.١ (CC BY 3.0)
                  </Text>
                ) : null}
                <ReadToChildEntry step={step} />
                <PrimaryButton
                  label="التالي ▶️"
                  color={colors.violet}
                  onPress={async () => {
                    const s2 = storeRef.current;
                    if (phase === 'teach') {
                      if (stepIndex + 1 >= lesson.steps.length) {
                        setStepIndex(0);
                        setPhase('practice');
                        await persist(s2, { phase: 'practice', stepIndex: 0 });
                      } else {
                        setStepIndex(stepIndex + 1);
                        await persist(s2, { phase: 'teach', stepIndex: stepIndex + 1 });
                      }
                    } else {
                      if (stepIndex + 1 >= remedTeach.length) {
                        setStepIndex(0);
                        setPhase('remediation-practice');
                        await persist(s2, { phase: 'remediation', stepIndex: 0 });
                      } else {
                        setStepIndex(stepIndex + 1);
                        await persist(s2, { phase: 'remediation', stepIndex: stepIndex + 1 });
                      }
                    }
                  }}
                />
              </View>
            );
          })()}
        </>
      )}

      {(phase === 'practice' || phase === 'remediation-practice') && (practiceItem || remedPracticeItem) && (
        <PracticeView
          item={phase === 'practice' ? practiceItem : remedPracticeItem!}
          teachSteps={lesson.steps}
          itemKey={`${lesson.id}-${phase}-${stepIndex}`}
          onDone={async (result) => {
            const s2 = storeRef.current;
            recordPractice(s2, lesson.skillId, result.solved);
            if (phase === 'practice') {
              if (stepIndex + 1 >= lesson.practice.length) {
                await persist(s2, { phase: 'test-a', stepIndex: 0 });
                startTestA(s2);
              } else {
                setStepIndex(stepIndex + 1);
                await persist(s2, { phase: 'practice', stepIndex: stepIndex + 1 });
              }
            } else {
              if (stepIndex + 1 >= remedPractice.length) {
                await persist(s2, { phase: 'test-a', stepIndex: 0 });
                startTestA(s2);
              } else {
                setStepIndex(stepIndex + 1);
                await persist(s2, { phase: 'remediation', stepIndex: stepIndex + 1 });
              }
            }
          }}
        />
      )}

      {phase === 'test-a' && testItems.length > 0 && (
        <TestRunner
          titleAr="لعبة الأسئلة"
          items={testItems}
          runKey={`${lesson.id}-testa-${testRun}`}
          onFinish={(answers) => void finishTestA(answers)}
        />
      )}

      {phase === 'result' && outcome && (
        <View style={s.card}>
          {outcome.unreliable ? (
            <>
              <Text style={{ fontSize: 44 * scale, textAlign: 'center' }}>🌿</Text>
              <Text style={{ fontSize: 21 * scale, fontWeight: '900', color: colors.text, textAlign: 'center', lineHeight: 30 * scale }}>
                لنلعب مرة أخرى بهدوء يا بطل
              </Text>
              <Text style={{ fontSize: 16 * scale, color: colors.muted, textAlign: 'center', lineHeight: 24 * scale }}>
                خذ وقتك وانظر إلى كل سؤال جيدًا قبل أن تلمس.
              </Text>
              <PrimaryButton label="العب من جديد" color={theme.accent} onPress={() => startTestA(storeRef.current)} />
            </>
          ) : outcome.passed ? (
            <>
              <LessonCompleteSequence
                tier={outcome.masteredNow ? 'mastery' : 'lesson'}
                starsEarned={lesson.reward.stars}
                newPiece={newPiece}
                growthStage={worldGrowthStage(store)}
                growthGrew={growthGrew}
                messageAr={lesson.reward.messageAr}
                onDone={() => setSeqDone(true)}
              />
              <Text style={{ fontSize: 17 * scale, color: colors.text, textAlign: 'center', lineHeight: 26 * scale }}>
                نجحت في لعبة الأسئلة الأولى! غدًا تنتظرك لعبة أسئلة جديدة بأسئلة مختلفة لتكسب قطعة البطل.
              </Text>
              {seqDone ? (
                <>
                  <PrimaryButton
                    label="الدرس التالي ▶️"
                    color={colors.violet}
                    onPress={() => {
                      const next = getRecoveryLessons().find(
                        (l) => l.id !== lesson.id && getSkillState(storeRef.current, l.skillId).masteredAt === null,
                      );
                      if (next) router.replace(`/recovery/lesson/${next.id}`);
                      else router.replace('/recovery');
                    }}
                  />
                  <PrimaryButton
                    label="العب مجددًا ↻"
                    color={colors.sky}
                    onPress={() => {
                      setStepIndex(0);
                      setPhase('teach');
                    }}
                  />
                  <PrimaryButton
                    label="العودة إلى البيت 🏠"
                    color={colors.violet}
                    onPress={() => router.replace(newPiece ? `/recovery?highlight=${newPiece.id}` : '/recovery')}
                  />
                </>
              ) : null}
            </>
          ) : (
            <>
              <HeroMascotV2 expression="encouraging" size={130} labelAr="البطل يشجعك" />
              <Text style={{ fontSize: 21 * scale, fontWeight: '900', color: colors.text, textAlign: 'center', lineHeight: 30 * scale }}>
                لعبت جيدًا يا بطل!
              </Text>
              <Text style={{ fontSize: 17 * scale, color: colors.text, textAlign: 'center', lineHeight: 26 * scale }}>
                لنتدرب قليلًا على ما يحتاج تقوية، ثم نلعب مرة أخرى.
              </Text>
              <PrimaryButton
                label="هيّا نتدرب 🌿"
                color={theme.accent}
                onPress={() => {
                  setStepIndex(0);
                  setPhase('remediation-teach');
                }}
              />
              <PrimaryButton label="العودة إلى البيت 🏠" color={colors.sky} onPress={() => router.replace('/recovery')} />
            </>
          )}
          <Text style={{ fontSize: 13 * scale, color: colors.muted, textAlign: 'center' }}>
            تقدّمك محفوظ دائمًا على هذا الجهاز
          </Text>
        </View>
      )}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  trialBanner: {
    backgroundColor: colors.surfaceAlt,
    borderRadius: radii.card,
    borderWidth: 2,
    borderColor: colors.gold,
    padding: spacing.md,
    gap: spacing.xs,
    alignItems: 'center',
  },
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing.lg, gap: spacing.md, paddingBottom: spacing.xl },
  center: { flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center', gap: spacing.md, padding: spacing.lg },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  backBtn: {
    minHeight: 56,
    minWidth: 84,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: radii.button,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.sm,
  },
  dots: { flexDirection: 'row', gap: 6, justifyContent: 'center' },
  dot: { width: 14, height: 14, borderRadius: 7 },
  dotDone: { backgroundColor: colors.success },
  dotNow: { backgroundColor: colors.orange },
  dotTodo: { backgroundColor: colors.border },
  card: {
    backgroundColor: colors.card,
    borderRadius: radii.card,
    borderWidth: 2,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.md,
  },
});
