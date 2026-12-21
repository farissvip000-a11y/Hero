// «مراجعة اليوم» runner: Test B (next local day, disjoint items) or a
// 5-question spaced review. Mastery celebration + hero piece unlock
// happen here when Test B passes.
import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { colors, radii, spacing, WORLD_THEMES } from '../../../src/theme/colors';
import { useTextScale } from '../../../src/components/hooks';
import { PrimaryButton } from '../../../src/components/ui';
import { TestRunner } from '../../../src/components/recovery/TestRunner';
import { LessonCompleteSequence } from '../../../src/components/recovery/LessonCompleteSequence';
import { getRecoveryLesson,
  hintSeenIds, type LessonBankItem } from '../../../src/components/recovery/lessons';
import {
  APP_VERSION,
  HERO_PIECES,
  REVIEW_QUESTION_COUNT,
  getSkillState,
  isPieceUnlocked,
  isReviewDue,
  isTestBUnlocked,
  loadRecoveryStore,
  recordTest,
  saveRecoveryStore,
  seenItemIds,
  selectTestItems,
  toEasternDigits,
  worldGrowthStage,
  type AnsweredItem,
  type HeroPiece,
  type RecordTestOutcome,
  type RecoveryStore,
} from '../../../src/recovery/progress';
import { emptyStore } from '../../../src/engine/recoveryProgress';

type Phase = 'loading' | 'locked' | 'test' | 'result' | 'nothing-due';

export default function RecoveryReview() {
  const { lessonId } = useLocalSearchParams<{ lessonId: string }>();
  const scale = useTextScale();
  const lesson = lessonId ? getRecoveryLesson(lessonId) : undefined;

  const [store, setStore] = useState<RecoveryStore>(emptyStore());
  const [phase, setPhase] = useState<Phase>('loading');
  const [kind, setKind] = useState<'test-b' | 'review'>('test-b');
  const [items, setItems] = useState<LessonBankItem[]>([]);
  const [run, setRun] = useState(0);
  const [outcome, setOutcome] = useState<RecordTestOutcome | null>(null);
  const [newPieces, setNewPieces] = useState<string[]>([]);
  const [newPieceObj, setNewPieceObj] = useState<HeroPiece | null>(null);
  const [growthGrew, setGrowthGrew] = useState(false);
  const [seqDone, setSeqDone] = useState(false);
  const loadedRef = useRef(false);
  const storeRef = useRef(store);
  storeRef.current = store;

  useEffect(() => {
    if (!lesson || loadedRef.current) return;
    loadedRef.current = true;
    void (async () => {
      const s = await loadRecoveryStore();
      setStore(s);
      storeRef.current = s;
      begin(s);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lesson]);

  if (!lesson) {
    return (
      <View style={s.center}>
        <Text style={{ fontSize: 20 * scale, fontWeight: '800', color: colors.text, textAlign: 'center' }}>
          هذا الدرس غير موجود
        </Text>
        <PrimaryButton label="العودة إلى البيت" onPress={() => router.replace('/recovery')} />
      </View>
    );
  }

  const theme = WORLD_THEMES[lesson.subject];

  function begin(fromStore: RecoveryStore) {
    if (!lesson) return;
    const now = new Date();
    const st = getSkillState(fromStore, lesson.skillId);
    if (isTestBUnlocked(st, now)) {
      const picked = selectTestItems(lesson.assessment.bank, lesson.assessment.total, {
        excludeIds: st.testA?.itemIds ?? [],
        seenIds: hintSeenIds(lesson, 'b', seenItemIds(fromStore, lesson.skillId)),
        seed: fromStore.testRecords.length + 101,
      });
      setKind('test-b');
      setItems(picked);
      setRun((r) => r + 1);
      setPhase('test');
    } else if (isReviewDue(st, now)) {
      const picked = selectTestItems(lesson.assessment.bank, REVIEW_QUESTION_COUNT, {
        excludeIds: st.lastTestItemIds,
        seenIds: seenItemIds(fromStore, lesson.skillId),
        seed: fromStore.testRecords.length + 202,
      });
      setKind('review');
      setItems(picked);
      setRun((r) => r + 1);
      setPhase('test');
    } else if (st.status === 'test-a-passed') {
      setPhase('locked');
    } else {
      setPhase('nothing-due');
    }
  }

  async function finish(answers: AnsweredItem[]) {
    if (!lesson) return;
    const s = storeRef.current;
    const before = HERO_PIECES.filter((p) => isPieceUnlocked(s, p)).map((p) => p.id);
    const stageBefore = worldGrowthStage(s);
    const result = recordTest(
      s,
      {
        skillId: lesson.skillId,
        kind,
        answers,
        passScore: lesson.assessment.passScore,
        bankVersion: lesson.assessment.bankVersion,
        audioMode: 'visual-fallback',
        appVersion: APP_VERSION,
      },
      lesson.reward.stars,
    );
    const after = HERO_PIECES.filter((p) => isPieceUnlocked(s, p) && !before.includes(p.id));
    setNewPieces(after.map((p) => `${p.icon} ${p.titleAr}`));
    setNewPieceObj(after[0] ?? null);
    setGrowthGrew(worldGrowthStage(s) > stageBefore);
    setSeqDone(false);
    setOutcome(result);
    setStore({ ...s });
    storeRef.current = s;
    await saveRecoveryStore(s);
    setPhase('result');
  }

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
          ⭐ مراجعة اليوم — {lesson.titleAr}
        </Text>
        <View style={{ width: 72 }} />
      </View>

      {phase === 'loading' && (
        <Text style={{ fontSize: 18 * scale, color: colors.muted, textAlign: 'center' }}>جاري التحضير…</Text>
      )}

      {phase === 'locked' && (
        <View style={s.card}>
          <Text style={{ fontSize: 44 * scale, textAlign: 'center' }}>🌙⭐</Text>
          <Text style={{ fontSize: 21 * scale, fontWeight: '900', color: colors.text, textAlign: 'center', lineHeight: 30 * scale }}>
            لعبة الأسئلة الثانية تأتي غدًا
          </Text>
          <Text style={{ fontSize: 16 * scale, color: colors.muted, textAlign: 'center', lineHeight: 25 * scale }}>
            نجحت في اللعبة الأولى! النوم يساعد عقلك على التذكر. عد غدًا للعبة أسئلة جديدة بأسئلة مختلفة.
          </Text>
          <PrimaryButton label="العب وتدرّب الآن 🎮" color={theme.accent} onPress={() => router.push(`/recovery/lesson/${lesson.id}`)} />
          <PrimaryButton label="العودة إلى البيت 🏠" color={colors.sky} onPress={() => router.replace('/recovery')} />
        </View>
      )}

      {phase === 'nothing-due' && (
        <View style={s.card}>
          <Text style={{ fontSize: 44 * scale, textAlign: 'center' }}>🌈</Text>
          <Text style={{ fontSize: 20 * scale, fontWeight: '900', color: colors.text, textAlign: 'center' }}>
            لا مراجعة اليوم
          </Text>
          <Text style={{ fontSize: 16 * scale, color: colors.muted, textAlign: 'center', lineHeight: 25 * scale }}>
            أكمل درسك أولًا، وستظهر مراجعة اليوم هنا عندما يحين وقتها.
          </Text>
          <PrimaryButton label="اذهب إلى الدرس" color={theme.accent} onPress={() => router.push(`/recovery/lesson/${lesson.id}`)} />
        </View>
      )}

      {phase === 'test' && items.length > 0 && (
        <TestRunner
          titleAr={kind === 'test-b' ? 'لعبة أسئلة اليوم' : 'مراجعة قصيرة'}
          items={items}
          runKey={`${lesson.id}-${kind}-${run}`}
          onFinish={(answers) => void finish(answers)}
        />
      )}

      {phase === 'result' && outcome && (
        <View style={s.card}>
          {outcome.unreliable ? (
            <>
              <Text style={{ fontSize: 44 * scale, textAlign: 'center' }}>🌿</Text>
              <Text style={{ fontSize: 21 * scale, fontWeight: '900', color: colors.text, textAlign: 'center' }}>
                لنلعب مرة أخرى بهدوء يا بطل
              </Text>
              <PrimaryButton label="العب من جديد" color={theme.accent} onPress={() => begin(storeRef.current)} />
            </>
          ) : outcome.masteredNow ? (
            <>
              <LessonCompleteSequence
                tier="mastery"
                starsEarned={lesson.reward.stars}
                newPiece={newPieceObj}
                growthStage={worldGrowthStage(store)}
                growthGrew={growthGrew}
                messageAr={`أتقنت «${lesson.titleAr}» يا بطل!`}
                onDone={() => setSeqDone(true)}
              />
              <Text style={{ fontSize: 16 * scale, color: colors.muted, textAlign: 'center', lineHeight: 25 * scale }}>
                نجحت في لعبتي أسئلة مختلفتين في يومين مختلفين — هذا إتقان حقيقي.
              </Text>
              {newPieces.slice(1).map((p) => (
                <Text key={p} style={{ fontSize: 20 * scale, fontWeight: '900', color: colors.orange, textAlign: 'center' }}>
                  🎁 قطعة بطل جديدة: {p}
                </Text>
              ))}
              {seqDone ? (
                <>
                  <PrimaryButton label="الدرس التالي ⬅️" color={theme.accent} onPress={() => router.replace('/recovery')} />
                  <PrimaryButton
                    label="العودة إلى البيت 🏠"
                    color={colors.violet}
                    onPress={() =>
                      router.replace(newPieceObj ? `/recovery?highlight=${newPieceObj.id}` : '/recovery')
                    }
                  />
                </>
              ) : null}
            </>
          ) : outcome.passed ? (
            <>
              <LessonCompleteSequence
                tier="lesson"
                starsEarned={lesson.reward.stars}
                newPiece={newPieceObj}
                growthStage={worldGrowthStage(store)}
                growthGrew={growthGrew}
                messageAr={outcome.stableNow ? 'إتقان ثابت! ذاكرتك قوية يا بطل 💎' : 'أحسنت! ما زلت تتذكر كل شيء'}
                onDone={() => setSeqDone(true)}
              />
              <Text style={{ fontSize: 16 * scale, color: colors.muted, textAlign: 'center' }}>
                المراجعة القادمة: {outcome.state.nextReviewAt ? toEasternDigits(outcome.state.nextReviewAt) : 'قريبًا'}
              </Text>
              {seqDone ? (
                <PrimaryButton label="العودة إلى البيت 🏠" color={theme.accent} onPress={() => router.replace('/recovery')} />
              ) : null}
            </>
          ) : (
            <>
              <Text style={{ fontSize: 44 * scale, textAlign: 'center' }}>💪🌟</Text>
              <Text style={{ fontSize: 21 * scale, fontWeight: '900', color: colors.text, textAlign: 'center' }}>
                لعبت جيدًا يا بطل!
              </Text>
              <Text style={{ fontSize: 16 * scale, color: colors.muted, textAlign: 'center', lineHeight: 25 * scale }}>
                {kind === 'test-b'
                  ? 'لنتدرب قليلًا في الدرس ثم نلعب لعبتي الأسئلة من جديد.'
                  : 'لنتدرب قليلًا، وستعود المراجعة قريبًا.'}
              </Text>
              <PrimaryButton label="اذهب إلى الدرس 🌿" color={theme.accent} onPress={() => router.push(`/recovery/lesson/${lesson.id}`)} />
              <PrimaryButton label="العودة إلى البيت 🏠" color={colors.sky} onPress={() => router.replace('/recovery')} />
            </>
          )}
        </View>
      )}
    </ScrollView>
  );
}

const s = StyleSheet.create({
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
  card: {
    backgroundColor: colors.card,
    borderRadius: radii.card,
    borderWidth: 2,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.md,
  },
});
