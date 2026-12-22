// Field-test mode (round 4, prompt 2): a guided observation session with a
// real child. The parent watches first and helps last, logging per-task
// outcomes, hint levels, errors, timings, and fatigue/boredom signs.
// Pseudonyms only; everything stays on the device (ha.fieldTest.v1).

import { useEffect, useRef, useState } from 'react';
import { View, Text, TextInput, StyleSheet, ScrollView, Share, Pressable } from 'react-native';
import { colors, radii, spacing, MIN_TOUCH } from '../src/theme/colors';
import { ScreenHeader, PrimaryButton, Card } from '../src/components/ui';
import { useTextScale } from '../src/components/hooks';
import ParentPinGate from '../src/components/ParentPinGate';
import {
  addTask,
  createSession,
  exportSessionArabic,
  exportSessionJson,
  finishSession,
  logTask,
  summarizeSession,
  GUIDED_SCENARIOS,
  OUTCOME_LABELS_AR,
  type FieldSession,
  type FieldTask,
  type TaskOutcome,
} from '../src/engine/fieldTest';
import {
  deleteFieldSession,
  loadFieldSessions,
  upsertFieldSession,
} from '../src/storage/fieldTestStore';

const OUTCOMES: TaskOutcome[] = ['independent', 'hinted', 'failed'];
const VIA_OPTIONS = [
  { id: 'audio', labelAr: 'الصوت' },
  { id: 'image', labelAr: 'الصورة' },
  { id: 'text', labelAr: 'قراءة النص' },
  { id: 'parent', labelAr: 'شرحي' },
];

function fmtClock(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export default function ParentFieldTest() {
  return (
    <ParentPinGate title="التجربة الميدانية">
      <FieldTestBody />
    </ParentPinGate>
  );
}

function FieldTestBody() {
  const scale = useTextScale();
  const [sessions, setSessions] = useState<FieldSession[]>([]);
  const [active, setActive] = useState<FieldSession | null>(null);
  const [viewing, setViewing] = useState<FieldSession | null>(null);
  const [childId, setChildId] = useState('');
  const [scenarioId, setScenarioId] = useState(GUIDED_SCENARIOS[0].id);
  const [newTaskText, setNewTaskText] = useState('');
  const [msg, setMsg] = useState('');
  const [elapsed, setElapsed] = useState(0);
  const sessionStartRef = useRef<number | null>(null);
  const taskStartRef = useRef<Record<string, number>>({});
  const [timingTaskId, setTimingTaskId] = useState<string | null>(null);

  useEffect(() => {
    (async () => setSessions(await loadFieldSessions()))();
  }, []);

  useEffect(() => {
    if (!active || active.endedAt) return;
    const t = setInterval(() => {
      if (sessionStartRef.current) {
        setElapsed(Math.floor((Date.now() - sessionStartRef.current) / 1000));
      }
    }, 1000);
    return () => clearInterval(t);
  }, [active]);

  async function persist(session: FieldSession) {
    setActive(session);
    setSessions(await upsertFieldSession(session));
  }

  function offsetNow(): number {
    return sessionStartRef.current ? Math.floor((Date.now() - sessionStartRef.current) / 1000) : 0;
  }

  async function startSession() {
    const name = childId.trim();
    if (!name) {
      setMsg('اكتب اسمًا مستعارًا للطفل (ليس اسمه الكامل)');
      return;
    }
    setMsg('');
    const session = createSession(name, scenarioId);
    sessionStartRef.current = Date.now();
    taskStartRef.current = {};
    setElapsed(0);
    setViewing(null);
    await persist(session);
  }

  async function patchTask(task: FieldTask, patch: Partial<FieldTask>) {
    if (!active) return;
    await persist(logTask(active, task.id, patch, offsetNow()));
  }

  function toggleTimer(task: FieldTask) {
    if (timingTaskId === task.id) {
      const started = taskStartRef.current[task.id] ?? Date.now();
      const dur = Math.max(1, Math.round((Date.now() - started) / 1000));
      setTimingTaskId(null);
      void patchTask(task, { durationSec: task.durationSec + dur });
    } else {
      taskStartRef.current[task.id] = Date.now();
      setTimingTaskId(task.id);
    }
  }

  async function patchObservations(patch: Partial<FieldSession['observations']>) {
    if (!active) return;
    await persist({ ...active, observations: { ...active.observations, ...patch } });
  }

  async function finish() {
    if (!active) return;
    const done = finishSession(active);
    await persist(done);
    setViewing(done);
    setActive(null);
    sessionStartRef.current = null;
  }

  const summary = active ? summarizeSession(active) : viewing ? summarizeSession(viewing) : null;

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content}>
      <ScreenHeader title="🔎 وضع التجربة الميدانية" />
      <Card>
        <Text style={[s.body, { fontSize: 15 * scale }]}>
          جلسة ملاحظة قصيرة (١٠–٢٠ دقيقة) بموافقة ولي الأمر. لاحظ أولًا وساعد أخيرًا،
          ويستطيع الطفل التوقف في أي لحظة. هذه ملاحظة عن التطبيق، وليست اختبارًا للطفل.
        </Text>
      </Card>

      {!active && !viewing ? (
        <>
          <Card>
            <Text style={[s.cardTitle, { fontSize: 17 * scale }]}>بدء جلسة جديدة</Text>
            <TextInput
              accessibilityLabel="الاسم المستعار للطفل"
              style={[s.input, { fontSize: 16 * scale }]}
              value={childId}
              onChangeText={setChildId}
              placeholder="اسم مستعار (مثال: بطل ١)"
              placeholderTextColor={colors.muted}
            />
            <Text style={[s.label, { fontSize: 15 * scale }]}>اختر السيناريو الأقرب لحالة الطفل:</Text>
            <View style={s.chips}>
              {GUIDED_SCENARIOS.map((sc) => (
                <Pressable
                  key={sc.id}
                  accessibilityLabel={`السيناريو: ${sc.titleAr}`}
                  accessibilityRole="button"
                  accessibilityState={{ selected: scenarioId === sc.id }}
                  style={[s.chip, scenarioId === sc.id && s.chipSelected]}
                  onPress={() => setScenarioId(sc.id)}
                >
                  <Text style={[s.chipText, { fontSize: 14 * scale }, scenarioId === sc.id && s.chipTextSelected]}>
                    {sc.titleAr}
                  </Text>
                </Pressable>
              ))}
            </View>
            {msg ? (
              <Text accessibilityRole="alert" style={[s.warn, { fontSize: 14 * scale }]}>{msg}</Text>
            ) : null}
            <PrimaryButton label="بدء الجلسة" onPress={() => void startSession()} accessibilityLabel="بدء جلسة التجربة الميدانية" />
          </Card>

          <Card>
            <Text style={[s.cardTitle, { fontSize: 17 * scale }]}>جلسات سابقة ({sessions.length})</Text>
            {sessions.length === 0 ? (
              <Text style={[s.body, { fontSize: 14 * scale }]}>لا جلسات بعد.</Text>
            ) : (
              sessions.map((sess) => {
                const sm = summarizeSession(sess);
                return (
                  <View key={sess.id} style={s.sessionRow}>
                    <Pressable
                      accessibilityLabel={`جلسة ${sess.childId} بتاريخ ${sess.dateISO}: نجاح مستقل ${sm.independentPercent}%`}
                      accessibilityHint="اضغط لعرض التقرير"
                      accessibilityRole="button"
                      style={s.sessionMain}
                      onPress={() => setViewing(sess)}
                    >
                      <Text style={[s.body, { fontSize: 15 * scale }]}>
                        {sess.childId} — {sess.dateISO} — مستقل {sm.independentPercent}% ({sm.loggedTasks}/{sm.totalTasks} مهمة)
                        {sess.endedAt ? '' : ' — غير منتهية'}
                      </Text>
                    </Pressable>
                    <Pressable
                      accessibilityLabel={`حذف جلسة ${sess.childId}`}
                      accessibilityRole="button"
                      style={s.smallBtn}
                      onPress={() => void deleteFieldSession(sess.id).then(setSessions)}
                    >
                      <Text style={[s.smallBtnText, { fontSize: 14 * scale }]}>حذف</Text>
                    </Pressable>
                  </View>
                );
              })
            )}
          </Card>
        </>
      ) : null}

      {active ? (
        <>
          <Card>
            <Text style={[s.cardTitle, { fontSize: 17 * scale }]}>
              جلسة {active.childId} — ⏱ {fmtClock(elapsed)}
            </Text>
            {summary ? (
              <Text style={[s.body, { fontSize: 14 * scale }]}>
                سُجّلت {summary.loggedTasks}/{summary.totalTasks} — مستقل {summary.independentPercent}% —
                أول نجاح: {summary.timeToFirstSuccessSec === null ? '—' : fmtClock(summary.timeToFirstSuccessSec)} —
                تلميحات: {summary.totalHints}
              </Text>
            ) : null}
          </Card>

          {active.tasks.map((task, i) => (
            <Card key={task.id}>
              <Text style={[s.body, { fontSize: 15 * scale, fontWeight: '700' }]}>
                {i + 1}. {task.activityAr}
              </Text>
              <View style={s.row}>
                <Pressable
                  accessibilityLabel={timingTaskId === task.id ? 'إيقاف مؤقّت المهمة' : 'بدء مؤقّت المهمة'}
                  accessibilityRole="button"
                  style={[s.smallBtn, timingTaskId === task.id && s.timerOn]}
                  onPress={() => toggleTimer(task)}
                >
                  <Text style={[s.smallBtnText, { fontSize: 14 * scale }]}>
                    {timingTaskId === task.id ? '⏹ إيقاف المؤقّت' : `⏱ بدء المؤقّت (${fmtClock(task.durationSec)})`}
                  </Text>
                </Pressable>
              </View>
              <View style={s.row}>
                {OUTCOMES.map((o) => (
                  <Pressable
                    key={o}
                    accessibilityLabel={`نتيجة المهمة: ${OUTCOME_LABELS_AR[o]}`}
                    accessibilityRole="button"
                    accessibilityState={{ selected: task.outcome === o }}
                    style={[s.outcomeBtn, task.outcome === o && s.outcomeSelected]}
                    onPress={() => void patchTask(task, { outcome: o })}
                  >
                    <Text style={[s.chipText, { fontSize: 14 * scale }, task.outcome === o && s.chipTextSelected]}>
                      {OUTCOME_LABELS_AR[o]}
                    </Text>
                  </Pressable>
                ))}
              </View>
              <View style={s.row}>
                <Text style={[s.label, { fontSize: 14 * scale }]}>مستوى التلميح:</Text>
                {[0, 1, 2, 3].map((lvl) => (
                  <Pressable
                    key={lvl}
                    accessibilityLabel={`مستوى التلميح ${lvl}`}
                    accessibilityRole="button"
                    accessibilityState={{ selected: task.hintLevel === lvl }}
                    style={[s.chip, task.hintLevel === lvl && s.chipSelected]}
                    onPress={() => void patchTask(task, { hintLevel: lvl as 0 | 1 | 2 | 3 })}
                  >
                    <Text style={[s.chipText, { fontSize: 14 * scale }, task.hintLevel === lvl && s.chipTextSelected]}>
                      {lvl}
                    </Text>
                  </Pressable>
                ))}
              </View>
              <View style={s.row}>
                <Text style={[s.label, { fontSize: 14 * scale }]}>الأخطاء: {task.errors}</Text>
                <Pressable
                  accessibilityLabel="زيادة عدد الأخطاء"
                  accessibilityRole="button"
                  style={s.chip}
                  onPress={() => void patchTask(task, { errors: task.errors + 1 })}
                >
                  <Text style={[s.chipText, { fontSize: 16 * scale }]}>+</Text>
                </Pressable>
                <Pressable
                  accessibilityLabel="إنقاص عدد الأخطاء"
                  accessibilityRole="button"
                  style={s.chip}
                  onPress={() => void patchTask(task, { errors: Math.max(0, task.errors - 1) })}
                >
                  <Text style={[s.chipText, { fontSize: 16 * scale }]}>−</Text>
                </Pressable>
              </View>
              <TextInput
                accessibilityLabel={`ملاحظة عن المهمة ${i + 1}`}
                style={[s.input, { fontSize: 14 * scale }]}
                value={task.notes}
                onChangeText={(v) => void patchTask(task, { notes: v })}
                placeholder="ملاحظة: أين توقف؟ ماذا جرّب؟"
                placeholderTextColor={colors.muted}
              />
            </Card>
          ))}

          <Card>
            <Text style={[s.cardTitle, { fontSize: 16 * scale }]}>إضافة مهمة</Text>
            <TextInput
              accessibilityLabel="نص المهمة الجديدة"
              style={[s.input, { fontSize: 15 * scale }]}
              value={newTaskText}
              onChangeText={setNewTaskText}
              placeholder="مثال: قراءة كلمة من لافتة"
              placeholderTextColor={colors.muted}
            />
            <PrimaryButton
              label="إضافة المهمة"
              color={colors.sky}
              onPress={() => {
                if (newTaskText.trim()) {
                  void persist(addTask(active, newTaskText.trim()));
                  setNewTaskText('');
                }
              }}
              accessibilityLabel="إضافة مهمة مخصصة للجلسة"
            />
          </Card>

          <Card>
            <Text style={[s.cardTitle, { fontSize: 16 * scale }]}>ملاحظات الجلسة</Text>
            <Text style={[s.label, { fontSize: 14 * scale }]}>هل فهم التعليمات؟</Text>
            <View style={s.row}>
              <Pressable
                accessibilityLabel="فهم التعليمات: نعم"
                accessibilityRole="button"
                accessibilityState={{ selected: active.observations.understoodInstructions === true }}
                style={[s.chip, active.observations.understoodInstructions === true && s.chipSelected]}
                onPress={() => void patchObservations({ understoodInstructions: true })}
              >
                <Text style={[s.chipText, { fontSize: 14 * scale }, active.observations.understoodInstructions === true && s.chipTextSelected]}>نعم</Text>
              </Pressable>
              <Pressable
                accessibilityLabel="فهم التعليمات: لا"
                accessibilityRole="button"
                accessibilityState={{ selected: active.observations.understoodInstructions === false }}
                style={[s.chip, active.observations.understoodInstructions === false && s.chipSelected]}
                onPress={() => void patchObservations({ understoodInstructions: false })}
              >
                <Text style={[s.chipText, { fontSize: 14 * scale }, active.observations.understoodInstructions === false && s.chipTextSelected]}>لا</Text>
              </Pressable>
            </View>
            <Text style={[s.label, { fontSize: 14 * scale }]}>فهمها من:</Text>
            <View style={s.chips}>
              {VIA_OPTIONS.map((v) => (
                <Pressable
                  key={v.id}
                  accessibilityLabel={`فهم التعليمات من ${v.labelAr}`}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active.observations.understoodVia === v.id }}
                  style={[s.chip, active.observations.understoodVia === v.id && s.chipSelected]}
                  onPress={() => void patchObservations({ understoodVia: v.id })}
                >
                  <Text style={[s.chipText, { fontSize: 14 * scale }, active.observations.understoodVia === v.id && s.chipTextSelected]}>
                    {v.labelAr}
                  </Text>
                </Pressable>
              ))}
            </View>
            <View style={s.row}>
              <Text style={[s.label, { fontSize: 14 * scale }]}>طلبات المساعدة: {active.observations.helpRequests}</Text>
              <Pressable
                accessibilityLabel="تسجيل طلب مساعدة"
                accessibilityRole="button"
                style={s.chip}
                onPress={() => void patchObservations({ helpRequests: active.observations.helpRequests + 1 })}
              >
                <Text style={[s.chipText, { fontSize: 16 * scale }]}>+</Text>
              </Pressable>
            </View>
            <View style={s.row}>
              <Pressable
                accessibilityLabel="ظهرت علامات التعب"
                accessibilityRole="button"
                accessibilityState={{ selected: active.observations.fatigueSigns }}
                style={[s.chip, active.observations.fatigueSigns && s.chipSelected]}
                onPress={() =>
                  void patchObservations({
                    fatigueSigns: !active.observations.fatigueSigns,
                    fatigueAtMinute: !active.observations.fatigueSigns
                      ? Math.floor(elapsed / 60)
                      : active.observations.fatigueAtMinute,
                  })
                }
              >
                <Text style={[s.chipText, { fontSize: 14 * scale }, active.observations.fatigueSigns && s.chipTextSelected]}>
                  😴 علامات تعب{active.observations.fatigueAtMinute !== null ? ` (دقيقة ${active.observations.fatigueAtMinute})` : ''}
                </Text>
              </Pressable>
              <Pressable
                accessibilityLabel="ظهرت علامات الملل"
                accessibilityRole="button"
                accessibilityState={{ selected: active.observations.boredomSigns }}
                style={[s.chip, active.observations.boredomSigns && s.chipSelected]}
                onPress={() => void patchObservations({ boredomSigns: !active.observations.boredomSigns })}
              >
                <Text style={[s.chipText, { fontSize: 14 * scale }, active.observations.boredomSigns && s.chipTextSelected]}>
                  😐 علامات ملل
                </Text>
              </Pressable>
            </View>
            <TextInput
              accessibilityLabel="ملاحظات عامة عن الجلسة"
              style={[s.input, { fontSize: 14 * scale }]}
              value={active.observations.notes}
              onChangeText={(v) => void patchObservations({ notes: v })}
              placeholder="ملاحظات: نقاط التوقف، شعور الطفل بكلماته…"
              placeholderTextColor={colors.muted}
              multiline
            />
            <TextInput
              accessibilityLabel="ملاحظات ولي الأمر الختامية"
              style={[s.input, { fontSize: 14 * scale }]}
              value={active.parentNotes}
              onChangeText={(v) => void persist({ ...active, parentNotes: v })}
              placeholder="ملاحظة ختامية لولي الأمر (اختياري)"
              placeholderTextColor={colors.muted}
              multiline
            />
          </Card>

          <PrimaryButton label="إنهاء الجلسة وعرض التقرير" onPress={() => void finish()} accessibilityLabel="إنهاء الجلسة وعرض ملخصها" />
        </>
      ) : null}

      {viewing && summary ? (
        <Card>
          <Text style={[s.cardTitle, { fontSize: 17 * scale }]}>
            تقرير جلسة {viewing.childId} — {viewing.dateISO}
          </Text>
          <Text style={[s.body, { fontSize: 15 * scale }]}>
            نجاح مستقل: {summary.independentPercent}% ({summary.independentCount}/{summary.loggedTasks}) —
            بمساعدة: {summary.hintedCount} — لم يستطع: {summary.failedCount}
            {'\n'}زمن أول نجاح: {summary.timeToFirstSuccessSec === null ? 'لم يتحقق' : fmtClock(summary.timeToFirstSuccessSec)} —
            تلميحات: {summary.totalHints} — أخطاء: {summary.totalErrors} — طلبات مساعدة: {summary.helpRequests}
          </Text>
          <Text style={[s.report, { fontSize: 13 * scale }]}>{exportSessionArabic(viewing)}</Text>
          <PrimaryButton
            label="مشاركة التقرير العربي"
            onPress={() => void Share.share({ message: exportSessionArabic(viewing) })}
            accessibilityLabel="مشاركة تقرير الجلسة بالعربية"
          />
          <PrimaryButton
            label="مشاركة البيانات (JSON)"
            color={colors.sky}
            onPress={() => void Share.share({ message: exportSessionJson(viewing) })}
            accessibilityLabel="مشاركة بيانات الجلسة بصيغة JSON"
          />
          <Pressable
            accessibilityLabel="العودة إلى قائمة الجلسات"
            accessibilityRole="button"
            style={s.smallBtn}
            onPress={() => setViewing(null)}
          >
            <Text style={[s.smallBtnText, { fontSize: 15 * scale }]}>عودة للجلسات</Text>
          </Pressable>
        </Card>
      ) : null}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing.md, gap: spacing.md },
  body: { color: colors.text, textAlign: 'right', writingDirection: 'rtl', lineHeight: 24 },
  label: { color: colors.text, fontWeight: '700', textAlign: 'right', writingDirection: 'rtl' },
  cardTitle: { fontWeight: '800', color: colors.text, textAlign: 'right', writingDirection: 'rtl' },
  warn: { color: colors.danger, textAlign: 'right', writingDirection: 'rtl' },
  report: { color: colors.muted, textAlign: 'right', writingDirection: 'rtl', lineHeight: 22 },
  input: {
    minHeight: MIN_TOUCH,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.button,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    textAlign: 'right',
    writingDirection: 'rtl',
    color: colors.text,
    backgroundColor: colors.card,
  },
  row: { flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap', alignItems: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: {
    minHeight: MIN_TOUCH,
    justifyContent: 'center',
    borderRadius: radii.chip,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
    paddingHorizontal: spacing.md,
  },
  chipSelected: { backgroundColor: colors.violet, borderColor: colors.violet },
  chipText: { color: colors.text, fontWeight: '700' },
  chipTextSelected: { color: '#fff' },
  outcomeBtn: {
    minHeight: MIN_TOUCH,
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: radii.button,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
    paddingHorizontal: spacing.sm,
  },
  outcomeSelected: { backgroundColor: colors.violet, borderColor: colors.violet },
  smallBtn: {
    minHeight: MIN_TOUCH,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: radii.button,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
    paddingHorizontal: spacing.md,
  },
  smallBtnText: { color: colors.text, fontWeight: '700' },
  timerOn: { backgroundColor: colors.wrongBg, borderColor: colors.orange },
  sessionRow: { flexDirection: 'row', gap: spacing.sm, alignItems: 'center' },
  sessionMain: { minHeight: MIN_TOUCH, flex: 1, justifyContent: 'center' },
});
