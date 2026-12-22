// Subject map (meeting 004): every textbook entry in book order, lesson by
// lesson — built = playable node, unbuilt = honest «قادم» in its correct
// position. Foundation + old skill worlds are content nodes before the book.
// Virtualized FlatList (no full-mount ScrollView list).
import { useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { colors, radii, spacing } from '../../src/theme/colors';
import { bookSubject, flatLessons, FOUNDATION, type BookLesson } from '../../src/content/book';
import { Breadcrumb } from '../../src/components/Chrome';
import { useTextScale } from '../../src/components/hooks';
import { getSkillState, loadRecoveryStore } from '../../src/recovery/progress';
import recoveryMeta from '../../src/content/recovery/meta.json';

const SKILL_BY_LESSON = new Map(
  (recoveryMeta as { lessons: { id: string; skillId: string }[] }).lessons.map((l) => [l.id, l.skillId]),
);
// Old skill worlds merged as content nodes (no page loss).
const EXTRA_NODES: Record<string, { title: string; icon: string; route: string }[]> = {
  arabic: [
    { title: 'حروف العربية', icon: '🔤', route: '/arabic' },
    { title: 'الحركات', icon: '✨', route: '/arabic/harakat' },
    { title: 'أصوات الحروف', icon: '🔊', route: '/arabic/phonics' },
    { title: 'كلماتي', icon: '📝', route: '/arabic/words' },
    { title: 'إملاء', icon: '✍️', route: '/arabic/dictation' },
    { title: 'طلاقة القراءة', icon: '📖', route: '/arabic/fluency' },
    { title: 'الكتابة', icon: '🖊️', route: '/arabic/write' },
    { title: 'قصص القراءة', icon: '📚', route: '/stories' },
  ],
  math: [
    { title: 'تدريب الحساب', icon: '🧮', route: '/math' },
    { title: 'مسائل لفظية', icon: '🧩', route: '/curriculum/word-problems' },
  ],
  english: [
    { title: 'حروف الإنجليزية', icon: '🔡', route: '/english' },
    { title: 'أصوات الإنجليزية', icon: '🔊', route: '/english/phonics' },
    { title: 'قراءة إنجليزية', icon: '📖', route: '/english/reading' },
    { title: 'حوارات', icon: '💬', route: '/english/dialogues' },
    { title: 'كتابة إنجليزية', icon: '✍️', route: '/english/writing' },
  ],
};
const GRAMMAR = [
  'الاسم المذكر والمؤنث', 'المفرد والمثنى والجمع', 'الضمائر المنفصلة', 'الضمير المتصل',
  'الضمير المستتر', 'أسماء الإشارة', 'الأسماء الموصولة', 'الهمزة: وصل وقطع ومواضعها', 'فعل الأمر',
];

type Row =
  | { kind: 'header'; key: string; title: string }
  | { kind: 'node'; key: string; title: string; icon: string; route: string; done?: boolean }
  | { kind: 'lesson'; key: string; lesson: BookLesson; unitTitle: string };

export default function SubjectMap() {
  const { subject: subjectId } = useLocalSearchParams<{ subject: string }>();
  const scale = useTextScale();
  const subject = bookSubject(subjectId);
  const [done, setDone] = useState<Set<string>>(new Set());
  const listRef = useRef<FlatList<Row>>(null);

  useEffect(() => {
    void Promise.all([
      AsyncStorage.getItem('curriculumDoneLessons').catch(() => null),
      loadRecoveryStore().catch(() => null),
    ]).then(([raw, store]) => {
      const set = new Set<string>(raw ? JSON.parse(raw) : []);
      if (store) {
        for (const [lessonId, skillId] of SKILL_BY_LESSON) {
          if (getSkillState(store, skillId).masteredAt) set.add(lessonId);
        }
      }
      setDone(set);
    });
  }, [subject.id]);

  const isDone = (l: BookLesson) =>
    done.has(l.id) || l.aliases.some((a) => done.has(a)) ||
    (l.route ? done.has(l.route.split('/').pop() ?? '') : false);
  const flat = flatLessons(subject);
  const currentId = flat.find((l) => l.status === 'built' && !isDone(l))?.id;

  const rows = useMemo<Row[]>(() => {
    const out: Row[] = [];
    const foundation = FOUNDATION[subject.id] ?? [];
    if (foundation.length) {
      out.push({ kind: 'header', key: 'h-foundation', title: '🌱 تأسيس قبل الكتاب' });
      for (const f of foundation) {
        out.push({ kind: 'node', key: `f-${f.id}`, title: f.titleAr, icon: '🌱', route: f.route, done: done.has(f.id) });
      }
    }
    for (const unit of subject.units) {
      out.push({
        kind: 'header', key: `h-${unit.n}`,
        title: `الوحدة ${unit.n}: ${unit.titleAsPrinted}${unit.page ? ` — ص${unit.page}` : ''}`,
      });
      for (const lesson of unit.lessons) {
        out.push({ kind: 'lesson', key: lesson.id, lesson, unitTitle: unit.titleAsPrinted });
      }
    }
    if (subject.id === 'arabic') {
      out.push({ kind: 'header', key: 'h-grammar', title: '✏️ قواعد من دروس الكتاب' });
      GRAMMAR.forEach((title, i) => {
        out.push({ kind: 'node', key: `gr-${i + 1}`, title, icon: '✏️', route: `/curriculum/gr-${i + 1}`, done: done.has(`gr-${i + 1}`) });
      });
    }
    const extras = EXTRA_NODES[subject.id] ?? [];
    if (extras.length) {
      out.push({ kind: 'header', key: 'h-extra', title: '🎲 تدريب وأنشطة' });
      for (const e of extras) out.push({ kind: 'node', key: `x-${e.route}`, ...e });
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subject.id, done]);

  // Auto-scroll to the current lesson so «التالي» is visible without hunting.
  useEffect(() => {
    if (!currentId) return;
    const idx = rows.findIndex((r) => r.kind === 'lesson' && r.lesson.id === currentId);
    if (idx > 6) {
      const t = setTimeout(() => {
        try { listRef.current?.scrollToIndex({ index: idx, viewPosition: 0.3, animated: false }); } catch { /* not laid out yet */ }
      }, 350);
      return () => clearTimeout(t);
    }
  }, [currentId, rows]);

  function renderLesson(lesson: BookLesson) {
    const built = lesson.status === 'built' && !!lesson.route;
    const finished = built && isDone(lesson);
    const current = lesson.id === currentId;
    const title = subject.id === 'english'
      ? `Lesson ${lesson.n}${lesson.functionBookmap ? ` — ${lesson.functionBookmap}` : ''}`
      : lesson.titleAsPrinted;
    return (
      <View>
        <Pressable
          focusable
          accessibilityRole="button"
          accessibilityState={{ disabled: !built }}
          accessibilityLabel={
            built
              ? `الدرس ${lesson.unit}.${lesson.n}: ${title}${finished ? '، منجز' : current ? '، درسك الحالي' : ''}`
              : `الدرس ${lesson.unit}.${lesson.n}: ${title}، قادم`
          }
          disabled={!built}
          style={[
            s.lesson,
            { borderColor: built ? subject.color : colors.border },
            current && s.lessonCurrent,
            !built && s.lessonComing,
          ]}
          onPress={() => lesson.route && router.push(lesson.route as never)}
        >
          <View style={[s.node, { backgroundColor: built ? subject.color : '#94A3B8' }]}>
            <Text style={{ fontSize: 17 * scale, fontWeight: '900', color: '#FFFFFF' }}>
              {finished ? '✓' : `${lesson.unit}.${lesson.n}`}
            </Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 18 * scale, fontWeight: '800', color: built ? colors.text : colors.muted }}>
              {title}
            </Text>
            <Text style={{ fontSize: 13 * scale, color: colors.muted }}>
              {lesson.page ? `صفحة ${lesson.page} في الكتاب` : 'من كتابك المدرسي'}
              {current ? ' — ▶️ درسك الحالي' : finished ? ' — ✅ منجز' : ''}
            </Text>
          </View>
          <Text style={{ fontSize: 16 * scale, fontWeight: '900', color: built ? subject.color : colors.muted }}>
            {built ? 'العب ▶️' : lesson.kind === 'appendix' ? '📎 ملحق' : '⏳ قادم'}
          </Text>
        </Pressable>
        {lesson.children?.map((child) => (
          <Pressable
            key={child.id}
            focusable
            accessibilityRole="button"
            accessibilityState={{ disabled: child.status !== 'built' }}
            accessibilityLabel={`${child.titleAr}${child.status === 'built' ? '' : '، قادم'}`}
            disabled={child.status !== 'built'}
            style={[s.child, child.status !== 'built' && s.lessonComing]}
            onPress={() => child.route && router.push(child.route as never)}
          >
            <Text style={{ fontSize: 16 * scale, fontWeight: '700', color: child.status === 'built' ? colors.text : colors.muted, flex: 1 }}>
              {child.kind === 'quran-memorize' ? '🕌' : '📖'} {child.titleAr}
            </Text>
            <Text style={{ fontSize: 15 * scale, fontWeight: '900', color: child.status === 'built' ? subject.color : colors.muted }}>
              {child.status === 'built' ? 'العب ▶️' : '⏳ قادم'}
            </Text>
          </Pressable>
        ))}
      </View>
    );
  }

  return (
    <View style={s.screen}>
      <Breadcrumb text={`${subject.titleAr} — ${subject.builtCount} دروس جاهزة من ${subject.lessonCount} بترتيب الكتاب`} />
      <FlatList
        ref={listRef}
        data={rows}
        keyExtractor={(r) => r.key}
        contentContainerStyle={s.content}
        initialNumToRender={10}
        windowSize={5}
        removeClippedSubviews
        onScrollToIndexFailed={() => undefined}
        ListHeaderComponent={
          <View style={s.head}>
            <Text style={{ fontSize: 44 }}>{subject.icon}</Text>
            <Text accessibilityRole="header" style={{ fontSize: 26 * scale, fontWeight: '900', color: colors.text, textAlign: 'center' }}>
              {subject.titleAr}
            </Text>
            <Text style={{ fontSize: 15 * scale, color: colors.muted, textAlign: 'center' }}>
              دروس الكتاب بالترتيب — اضغط درسك الحالي الكبير
            </Text>
          </View>
        }
        renderItem={({ item }) => {
          if (item.kind === 'header') {
            return (
              <Text accessibilityRole="header" style={[s.unitHead, { fontSize: 19 * scale }]}>
                {item.title}
              </Text>
            );
          }
          if (item.kind === 'node') {
            return (
              <Pressable
                focusable
                accessibilityRole="button"
                accessibilityLabel={item.title}
                style={[s.lesson, { borderColor: colors.border }]}
                onPress={() => router.push(item.route as never)}
              >
                <Text style={{ fontSize: 26 }}>{item.done ? '✅' : item.icon}</Text>
                <Text style={{ flex: 1, fontSize: 17 * scale, fontWeight: '700', color: colors.text }}>{item.title}</Text>
                <Text style={{ fontSize: 16 * scale, fontWeight: '900', color: subject.color }}>العب ▶️</Text>
              </Pressable>
            );
          }
          return renderLesson(item.lesson);
        }}
      />
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing.lg, gap: spacing.sm, paddingBottom: spacing.xl },
  head: { alignItems: 'center', gap: spacing.xs, paddingBottom: spacing.sm },
  unitHead: { fontWeight: '900', color: colors.text, paddingTop: spacing.md, paddingBottom: spacing.xs },
  lesson: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 72,
    backgroundColor: colors.card, borderRadius: radii.card, borderWidth: 2, padding: spacing.md,
  },
  lessonCurrent: { borderWidth: 4, minHeight: 88, backgroundColor: colors.surfaceAlt },
  lessonComing: { opacity: 0.75 },
  node: {
    width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center',
  },
  child: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 56,
    marginStart: spacing.xl, marginTop: spacing.xs, backgroundColor: colors.card,
    borderRadius: radii.card, borderWidth: 1, borderColor: colors.border, padding: spacing.md,
  },
});
