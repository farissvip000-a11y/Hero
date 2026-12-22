import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { colors, radii, spacing } from '../../../src/theme/colors';
import { useTextScale } from '../../../src/components/hooks';
import { PrimaryButton } from '../../../src/components/ui';
import { TestRunner } from '../../../src/components/recovery/TestRunner';
import { lessonMetasBySubject, loadRecoveryLesson, SUBJECT_META, type LessonBankItem, type RecoveryLessonUI } from '../../../src/components/recovery/lessons';
import {
  recordPlacement,
  selectTestItems,
  type AnsweredItem,
} from '../../../src/engine/recoveryProgress';
import { APP_VERSION, loadRecoveryStore, saveRecoveryStore } from '../../../src/recovery/progress';

/**
 * Placement mini-test (MEASUREMENT_01 §2 / G5): 6 game questions that only
 * route the child (full vs shortened teach). Never seeds mastery evidence.
 */
export default function PlacementScreen() {
  const { subject } = useLocalSearchParams<{ subject: string }>();
  const router = useRouter();
  const scale = useTextScale();
  const subj = subject === 'math' || subject === 'quran' || subject === 'islamic' ? subject : 'arabic';
  const [lesson, setLesson] = useState<RecoveryLessonUI | undefined>(undefined);
  const [lessonLoaded, setLessonLoaded] = useState(false);
  useEffect(() => { let live = true; const first = lessonMetasBySubject(subj)[0]; if (!first) { setLessonLoaded(true); return; } void loadRecoveryLesson(first.id).then((l) => { if (live) { setLesson(l); setLessonLoaded(true); } }); return () => { live = false; }; }, [subj]);
  const [items, setItems] = useState<LessonBankItem[]>([]);
  const [done, setDone] = useState(false);
  const doneRef = useRef(false);

  useEffect(() => {
    if (!lesson) return;
    setItems(
      selectTestItems(lesson.assessment.bank, 6, { seed: 777 }) as LessonBankItem[],
    );
  }, [lesson]);

  if (!lesson) {
    return (
      <View style={s.center}>
        <Text style={{ fontSize: 20 * scale, fontWeight: '800', color: colors.text }}>{lessonLoaded ? 'لا درس هنا بعد' : 'جاري التحميل…'}</Text>
        <PrimaryButton label="عودة" color={colors.sky} onPress={() => router.back()} />
      </View>
    );
  }

  async function finish(answers: AnsweredItem[]) {
    if (doneRef.current) return;
    doneRef.current = true;
    const store = await loadRecoveryStore();
    recordPlacement(store, {
      skillId: lesson!.skillId,
      answers,
      bankVersion: lesson!.assessment.bankVersion,
      audioMode: 'visual-fallback',
      appVersion: APP_VERSION,
    });
    await saveRecoveryStore(store);
    setDone(true);
  }

  if (done) {
    return (
      <View style={s.center}>
        <Text style={{ fontSize: 64 * scale }}>🦸</Text>
        <Text style={{ fontSize: 26 * scale, fontWeight: '900', color: colors.text, textAlign: 'center' }}>
          أحسنت يا بطل! 🎉
        </Text>
        <Text style={{ fontSize: 16 * scale, color: colors.muted, textAlign: 'center' }}>
          عرفنا من أين نبدأ معك. هيا إلى الدرس!
        </Text>
        <PrimaryButton
          label="▶️ إلى الدرس"
          color={colors.green}
          onPress={() => router.replace(`/recovery/lesson/${lesson.id}`)}
        />
      </View>
    );
  }

  return (
    <View style={s.wrap}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="تخطي لعبة البداية والذهاب إلى الدرس"
        style={s.skip}
        onPress={() => router.replace(`/recovery/lesson/${lesson.id}`)}
      >
        <Text style={{ fontSize: 15 * scale, fontWeight: '800', color: colors.muted }}>تخطي ➜</Text>
      </Pressable>
      <Text style={{ fontSize: 22 * scale, fontWeight: '900', color: colors.text, textAlign: 'center' }}>
        {SUBJECT_META[subj].icon} لعبة البداية
      </Text>
      <Text style={{ fontSize: 15 * scale, color: colors.muted, textAlign: 'center' }}>
        ٦ أسئلة صغيرة لنتعرف عليك — بلا درجات وبلا خوف!
      </Text>
      {items.length > 0 ? (
        <TestRunner titleAr="لعبة البداية" items={items} runKey={`placement-${subj}`} onFinish={finish} />
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: colors.bg, padding: spacing.md, gap: spacing.md },
  center: {
    flex: 1,
    backgroundColor: colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
    padding: spacing.lg,
  },
  skip: { alignSelf: 'flex-start', minHeight: 48, justifyContent: 'center', paddingHorizontal: spacing.sm },
});
