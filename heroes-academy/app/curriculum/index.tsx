import { useEffect, useState } from 'react';
import { View, Text, Pressable, FlatList, StyleSheet } from 'react-native';
import { router } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { content } from '../../src/content';
import { curriculumContent } from '../../src/content/curriculumContent';
import { colors, radii, spacing, MIN_TOUCH, WORLD_THEMES } from '../../src/theme/colors';
import { ScreenHeader, AnimatedProgressBar } from '../../src/components/ui';
import { useTextScale } from '../../src/components/hooks';
import { getAllMastery, getMasteryState, type MasteryStateName } from '../../src/components/engineAdapter';
import { MATH_LADDER, nextRung, rungProven, rungAvailable, lessonGate } from '../../src/engine/mathLadder';

export const CURRICULUM_DONE_KEY = 'curriculumDoneLessons';
export async function loadDoneLessons(): Promise<Set<string>> {
  try { const raw = await AsyncStorage.getItem(CURRICULUM_DONE_KEY); return new Set(raw ? JSON.parse(raw) : []); }
  catch { return new Set(); }
}
export async function markLessonDone(id: string): Promise<void> {
  const done = await loadDoneLessons(); done.add(id);
  await AsyncStorage.setItem(CURRICULUM_DONE_KEY, JSON.stringify([...done]));
}

export default function CurriculumHome() {
  const scale = useTextScale();
  const [done, setDone] = useState<Set<string>>(new Set());
  const [states, setStates] = useState<Record<string, MasteryStateName>>({});
  const [foundationReady, setFoundationReady] = useState(true);
  useEffect(() => {
    (async () => {
      setDone(await loadDoneLessons());
      const all = await getAllMastery();
      const out: Record<string, MasteryStateName> = {};
      Object.keys(all).forEach((k) => { out[k] = getMasteryState(all[k]); });
      setStates(out);
      const blending = getMasteryState(all['ar-blending']);
      setFoundationReady(blending === 'temp-mastered' || blending === 'stable-mastered' || blending === 'learning');
    })();
  }, []);

  const ar = curriculumContent.curriculumArabic as any;
  const ma = curriculumContent.curriculumMath as any;
  const plan = (curriculumContent.weeklyPlan as any).weeks as any[];
  const nr = nextRung(states);
  const currentWeek = plan.find((w) => [...w.arabic, ...w.math].some((id: string) => !done.has(id))) ?? plan[plan.length - 1];

  function unitCard(unit: any, domain: 'ar' | 'math') {
    const total = unit.lessons.length;
    const finished = unit.lessons.filter((l: any) => done.has(l.id)).length;
    return (
      <View key={unit.id} style={s.unitCard}>
        <Text style={{ fontSize: 20 * scale, fontWeight: '800', color: colors.text }}>{unit.emoji} {unit.title}</Text>
        <Text style={{ fontSize: 14 * scale, color: colors.muted }}>أنجزت {finished} من {total} دروس</Text>
        <AnimatedProgressBar ratio={total ? finished / total : 0} color={domain === 'ar' ? '#0F766E' : '#0284C7'} />
        {unit.lessons.map((l: any) => {
          const gate = domain === 'math' ? lessonGate(l.id, states) : null;
          const locked = !!gate && !gate.allowed && !done.has(l.id);
          return (
            <Pressable key={l.id} accessibilityLabel={`درس ${l.title}${locked ? '، يحتاج تأسيسًا أولًا' : ''}`} accessibilityRole="button" style={s.lessonRow}
              onPress={() => router.push(`/curriculum/${l.id}` as never)}>
              <Text style={{ fontSize: 18 }}>{done.has(l.id) ? '✅' : locked ? '🔒' : l.kind === 'poem' ? '🎵' : '📖'}</Text>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 16 * scale, fontWeight: '700', color: colors.text }}>{l.title}</Text>
                {locked && gate?.missingRungs[0] ? (
                  <Text style={{ fontSize: 12 * scale, color: colors.muted }}>أكمل أولًا: {gate.missingRungs[0].titleAr}</Text>
                ) : null}
              </View>
              <Text style={{ fontSize: 14, color: colors.muted }}>{l.kind === 'poem' ? 'قصيدة' : domain === 'math' ? 'رياضيات' : 'قراءة'}</Text>
            </Pressable>
          );
        })}
      </View>
    );
  }

  // Virtualized rows (Fariss 2026-12-21 lag fix): unit cards render on
  // demand instead of the whole curriculum mounting in one ScrollView.
  type Row =
    | { kind: 'section'; key: string; title: string }
    | { kind: 'unit'; key: string; unit: any; domain: 'ar' | 'math' }
    | { kind: 'grammar'; key: string }
    | { kind: 'wordProblems'; key: string };
  const rows: Row[] = [
    { kind: 'section', key: 'sec-ar', title: '📖 اللغة العربية' },
    ...ar.units.map((u: any): Row => ({ kind: 'unit', key: `ar-${u.id}`, unit: u, domain: 'ar' })),
    { kind: 'grammar', key: 'grammar' },
    { kind: 'section', key: 'sec-math', title: '🔢 الرياضيات' },
    ...ma.units.map((u: any): Row => ({ kind: 'unit', key: `ma-${u.id}`, unit: u, domain: 'math' })),
    { kind: 'wordProblems', key: 'word-problems' },
  ];

  function renderRow({ item }: { item: Row }) {
    if (item.kind === 'section') return <Text style={[s.section, { fontSize: 21 * scale }]}>{item.title}</Text>;
    if (item.kind === 'unit') return unitCard(item.unit, item.domain);
    if (item.kind === 'grammar') {
      return (
        <View style={s.unitCard}>
          <Text style={{ fontSize: 20 * scale, fontWeight: '800', color: colors.text }}>✏️ قواعد اللغة</Text>
          <Text style={{ fontSize: 14 * scale, color: colors.muted }}>موضوعات قواعد كتابك مع تدريبات</Text>
          {ar.grammar.map((g: any) => (
            <Pressable key={g.id} accessibilityLabel={`قواعد ${g.title}`} accessibilityRole="button" style={s.lessonRow}
              onPress={() => router.push(`/curriculum/${g.id}` as never)}>
              <Text style={{ fontSize: 18 }}>{done.has(g.id) ? '✅' : '✏️'}</Text>
              <Text style={{ fontSize: 16 * scale, fontWeight: '700', color: colors.text, flex: 1 }}>{g.title}</Text>
              <Text style={{ fontSize: 14, color: colors.muted }}>{g.drills.length} تدريبات</Text>
            </Pressable>
          ))}
        </View>
      );
    }
    return (
      <View style={s.unitCard}>
        <Text style={{ fontSize: 20 * scale, fontWeight: '800', color: colors.text }}>🧮 مسائل لفظية من المنهج</Text>
        <Pressable accessibilityLabel="مسائل لفظية" accessibilityRole="button" style={s.lessonRow}
          onPress={() => router.push('/curriculum/word-problems' as never)}>
          <Text style={{ fontSize: 18 }}>🧮</Text>
          <Text style={{ fontSize: 16 * scale, fontWeight: '700', color: colors.text, flex: 1 }}>مسائل سودانية لكل وحدة</Text>
          <Text style={{ fontSize: 14, color: colors.muted }}>{ma.wordProblems.length} مسألة</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <FlatList
      style={s.wrap}
      contentContainerStyle={{ gap: spacing.md, paddingBottom: 32 }}
      data={rows}
      keyExtractor={(r) => r.key}
      renderItem={renderRow}
      initialNumToRender={4}
      windowSize={5}
      ListHeaderComponent={<View style={{ gap: spacing.md }}>
      <ScreenHeader title="📚 منهج الصف الرابع" instructionAr="وحدات كتابك المدرسي بالترتيب: عربي ورياضيات" theme={WORLD_THEMES.curriculum} />
      {!foundationReady ? (
        <Pressable accessibilityLabel="ابدأ التأسيس في الحروف والأصوات" accessibilityRole="button" style={s.hint}
          onPress={() => router.push('/arabic/phonics' as never)}>
          <Text style={{ fontSize: 15 * scale, color: colors.text, fontWeight: '700' }}>💡 نصيحة البطل: أكمل الصوتيات ودمج المقاطع في عالم العربية أولًا، ثم عد إلى نصوص المنهج لتقرأها بسهولة.</Text>
        </Pressable>
      ) : null}

      <View style={s.unitCard}>
        <Text style={{ fontSize: 20 * scale, fontWeight: '800', color: colors.text }}>🧮 سلّم أساسيات الرياضيات</Text>
        <Text style={{ fontSize: 14 * scale, color: colors.muted }}>من ١+١ خطوة خطوة حتى دروس الكتاب. لا درس قبل إتقان ما قبله.</Text>
        {nr ? (
          <Pressable accessibilityLabel={`الخطوة التالية: ${nr.titleAr}`} accessibilityRole="button" style={s.nextRung}
            onPress={() => router.push(nr.practiceRoute as never)}>
            <Text style={{ fontSize: 16 * scale, fontWeight: '800', color: '#FFFFFF' }}>▶ خطوتك التالية: {nr.titleAr}</Text>
            <Text style={{ fontSize: 13 * scale, color: '#E0F2FE' }}>{nr.exampleAr}</Text>
          </Pressable>
        ) : (
          <Text style={{ fontSize: 15 * scale, fontWeight: '700', color: colors.success }}>🎉 أتقنت كل درجات السلّم!</Text>
        )}
        {MATH_LADDER.map((r) => {
          const proven = rungProven(r, states);
          const available = rungAvailable(r, states);
          return (
            <View key={r.id} style={s.rungRow}>
              <Text style={{ fontSize: 16 }}>{proven ? '✅' : available ? '⭐' : '🔒'}</Text>
              <Text style={{ fontSize: 14 * scale, color: proven || available ? colors.text : colors.muted, flex: 1, fontWeight: available && !proven ? '800' : '400' }}>{r.titleAr}</Text>
            </View>
          );
        })}
      </View>

      <View style={s.unitCard}>
        <Text style={{ fontSize: 20 * scale, fontWeight: '800', color: colors.text }}>🗓️ خطة الأسابيع (١٢ أسبوعًا)</Text>
        <Text style={{ fontSize: 14 * scale, color: colors.muted }}>أنت في الأسبوع {currentWeek.week}: {currentWeek.gateAr}</Text>
        {plan.map((w) => {
          const ids = [...w.arabic, ...w.math];
          const fin = ids.filter((id: string) => done.has(id)).length;
          return (
            <View key={w.week} style={s.rungRow}>
              <Text style={{ fontSize: 16 }}>{ids.length && fin === ids.length ? '✅' : w.week === currentWeek.week ? '⭐' : '•'}</Text>
              <Text style={{ fontSize: 14 * scale, color: colors.text, flex: 1 }}>الأسبوع {w.week}: {w.gateAr} ({fin}/{ids.length})</Text>
            </View>
          );
        })}
      </View>

      </View>}
    />
  );
}

const s = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: colors.bg, padding: spacing.lg },
  section: { fontWeight: '800', color: colors.text },
  hint: { backgroundColor: '#FEF3C7', borderRadius: radii.card, padding: spacing.md, borderWidth: 2, borderColor: '#F59E0B' },
  unitCard: { backgroundColor: colors.card, borderRadius: radii.card, padding: spacing.lg, gap: spacing.sm, borderWidth: 2, borderColor: colors.border },
  lessonRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: MIN_TOUCH, paddingVertical: 6, borderTopWidth: 1, borderTopColor: colors.border },
  nextRung: { backgroundColor: '#0284C7', borderRadius: radii.card, padding: spacing.md, gap: 4, minHeight: 56 },
  rungRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 36 },
});
