// «سجّل بصوتك لأي درس» (meeting 005, Team 4): Fariss records his own
// voice for ANY lesson element — subject -> lesson -> element picker
// from the generated lesson-record index. His recording («بصوت فارس»)
// attaches as an override that plays immediately in the lesson, above
// generated/human clips; re-record/delete anytime; one-file backup
// export/import. Behind the parent PIN; the child never sees this.
// Quran is absent by design: official-reciter audio only.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useAudioPlayer } from 'expo-audio';
import { colors, radii, spacing, MIN_TOUCH } from '../src/theme/colors';
import { Card, PrimaryButton, ScreenHeader } from '../src/components/ui';
import { useTextScale, loadSpeak } from '../src/components/hooks';
import ParentPinGate from '../src/components/ParentPinGate';
import indexData from '../src/content/studio/lesson-record-index.json';
import {
  FARISS_VOICE_LABEL_AR,
  overrideKeyForElement,
  overridesTotalBytes,
  type FarissOverrideMeta,
  type RecordingLang,
} from '../src/engine/lessonRecording';
import {
  attachFarissRecording,
  clearFarissRecordings,
  deleteFarissRecording,
  exportFarissBackup,
  farissRecordingUri,
  importFarissBackupText,
  loadFarissIndex,
  reconcileFarissIndex,
  type FarissIndexEntry,
} from '../src/storage/lessonRecordingStore';
import { useLessonRecorder } from '../src/components/studio/useLessonRecorder';
import { formatBytes, formatMs } from '../src/components/studio/useStudio';

interface ElementItem { t: string; k: string; l: RecordingLang; c: string | null }
interface LessonItem { id: string; titleAr: string; elements: ElementItem[] }
interface SubjectItem { id: string; titleAr: string; icon: string; lessons: LessonItem[] }

const INDEX = indexData as unknown as {
  totalLessons: number;
  totalElements: number;
  subjects: SubjectItem[];
};

const ELEMENT_PAGE = 60;

export default function ParentStudioLesson() {
  return (
    <ParentPinGate title="🎙️ سجّل بصوتك لأي درس" requireFreshAuth>
      <LessonRecordBody />
    </ParentPinGate>
  );
}

function LessonRecordBody() {
  const scale = useTextScale();
  const recorder = useLessonRecorder();
  const previewPlayer = useAudioPlayer(null, 100);

  const [subjectId, setSubjectId] = useState(INDEX.subjects[0]?.id ?? 'arabic');
  const [lessonId, setLessonId] = useState<string | null>(null);
  const [elementIdx, setElementIdx] = useState<number | null>(null);
  const [query, setQuery] = useState('');
  const [noClipFirst, setNoClipFirst] = useState(false);
  const [shown, setShown] = useState(ELEMENT_PAGE);
  const [recordings, setRecordings] = useState<FarissIndexEntry[]>([]);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmWipe, setConfirmWipe] = useState(false);
  const webAudioRef = useRef<{ pause(): void } | null>(null);

  const refreshRecordings = useCallback(async () => {
    setRecordings(await reconcileFarissIndex().catch(() => loadFarissIndex()));
  }, []);

  useEffect(() => { void refreshRecordings(); }, [refreshRecordings]);

  const subject = INDEX.subjects.find((s) => s.id === subjectId) ?? INDEX.subjects[0];
  const lesson = subject?.lessons.find((l) => l.id === lessonId) ?? null;

  const recordedByKey = useMemo(
    () => new Map(recordings.map((r) => [r.key, r])),
    [recordings],
  );
  const recordedLessonIds = useMemo(
    () => new Set(recordings.map((r) => r.lessonId)),
    [recordings],
  );

  const elements = useMemo(() => {
    if (!lesson) return [];
    let list = lesson.elements.map((e, i) => ({ ...e, i }));
    const q = query.trim();
    if (q) list = list.filter((e) => e.t.includes(q) || e.k.includes(q));
    if (noClipFirst) list = [...list].sort((a, b) => Number(!!a.c) - Number(!!b.c));
    return list;
  }, [lesson, query, noClipFirst]);

  const element = lesson && elementIdx !== null ? lesson.elements[elementIdx] ?? null : null;
  const elementKey = element ? overrideKeyForElement(element.t, element.l, element.c) : null;
  const existing = elementKey ? recordedByKey.get(elementKey) : undefined;

  function pickSubject(id: string) {
    setSubjectId(id);
    setLessonId(null);
    setElementIdx(null);
    setQuery('');
    recorder.discardTake();
  }
  function pickLesson(id: string) {
    setLessonId(id);
    setElementIdx(null);
    setQuery('');
    setShown(ELEMENT_PAGE);
    recorder.discardTake();
  }
  function pickElement(i: number) {
    setElementIdx(i);
    setConfirmDelete(false);
    setMsg('');
    recorder.discardTake();
  }

  async function playUri(uri: string) {
    if (Platform.OS === 'web') {
      try {
        webAudioRef.current?.pause();
        const el = new (globalThis as unknown as { Audio: new (src: string) => { play(): Promise<void>; pause(): void } }).Audio(uri);
        webAudioRef.current = el;
        await el.play();
        return;
      } catch { /* fall through to expo player */ }
    }
    try {
      previewPlayer.replace({ uri });
      previewPlayer.play();
    } catch {
      setMsg('تعذّر تشغيل المعاينة');
    }
  }

  async function listenCurrent() {
    if (!element) return;
    if (existing) {
      const uri = await farissRecordingUri(existing);
      if (uri) { await playUri(uri); return; }
    }
    if (element.c) {
      const speak = await loadSpeak();
      const ok = await speak.playClip(element.c);
      if (!ok) setMsg('الصوت الجاهز لهذا العنصر لا يعمل الآن — تسجيلك سيحلّ محله فورًا');
    }
  }

  async function attach() {
    if (!element || !lesson || !subject || !elementKey || !recorder.take || busy) return;
    setBusy(true);
    try {
      const meta: FarissOverrideMeta = {
        key: elementKey,
        text: element.t,
        lang: element.l,
        subjectId: subject.id,
        lessonId: lesson.id,
        lessonTitleAr: lesson.titleAr,
        kindAr: element.k,
        mime: recorder.take.mime,
        durationMs: Math.round(recorder.take.durationMs),
        sizeBytes: recorder.take.sizeBytes,
        createdAt: new Date().toISOString(),
        source: 'fariss',
      };
      await attachFarissRecording(meta, {
        blob: recorder.take.blob,
        fileUri: recorder.take.fileUri,
      });
      recorder.discardTake();
      await refreshRecordings();
      setMsg(`✅ اعتُمد ${FARISS_VOICE_LABEL_AR} — يعمل الآن فورًا في الدرس فوق أي صوت آخر، ويبقى بعد إغلاق التطبيق`);
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'تعذّر حفظ التسجيل');
    } finally {
      setBusy(false);
    }
  }

  async function removeExisting() {
    if (!elementKey || busy) return;
    if (!confirmDelete) { setConfirmDelete(true); return; }
    setBusy(true);
    try {
      await deleteFarissRecording(elementKey);
      setConfirmDelete(false);
      await refreshRecordings();
      setMsg('حُذف تسجيلك لهذا العنصر — عاد الصوت الجاهز كما كان');
    } finally {
      setBusy(false);
    }
  }

  async function doExport() {
    setBusy(true);
    try {
      const out = await exportFarissBackup();
      setMsg(out.ok
        ? `📦 صُدّرت نسخة احتياطية واحدة فيها ${out.count} تسجيلًا (${out.fileName}) — احفظها في مكان آمن`
        : out.errorAr ?? 'تعذّر التصدير');
    } finally {
      setBusy(false);
    }
  }

  function doImportWeb() {
    const doc = (globalThis as { document?: { createElement(tag: string): any; body: { appendChild(el: any): void } } }).document;
    if (!doc) return;
    const input = doc.createElement('input');
    input.type = 'file';
    input.accept = 'application/json,.json';
    input.style.display = 'none';
    doc.body.appendChild(input);
    input.onchange = async () => {
      input.remove();
      const file = input.files?.[0];
      if (!file) return;
      setBusy(true);
      try {
        const out = await importFarissBackupText(await file.text());
        await refreshRecordings();
        setMsg(out.ok
          ? `✅ استُورد ${out.imported} تسجيلًا${out.skippedOlder ? `، وتُرك ${out.skippedOlder} أقدم من الموجود` : ''}${out.dropped ? `، ورُفض ${out.dropped} غير صالح` : ''}`
          : out.errorAr ?? 'تعذّر الاستيراد');
      } finally {
        setBusy(false);
      }
    };
    input.click();
  }

  async function doWipe() {
    if (!confirmWipe) { setConfirmWipe(true); return; }
    setBusy(true);
    try {
      await clearFarissRecordings();
      setConfirmWipe(false);
      await refreshRecordings();
      setMsg('مُسحت كل تسجيلاتك من هذا الجهاز');
    } finally {
      setBusy(false);
    }
  }

  const body = { fontSize: 15 * scale };
  const small = { fontSize: 13.5 * scale };

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content}>
      <ScreenHeader title="🎙️ سجّل بصوتك لأي درس" />
      <Text style={[s.body, body]}>
        اختر المادة ثم الدرس ثم العنصر، وسجّل بصوتك. تسجيلك «{FARISS_VOICE_LABEL_AR}» يعمل
        فورًا في الدرس فوق أي صوت مولّد أو جاهز، ويبقى محفوظًا على جهازك بعد إغلاق التطبيق.
        القرآن غير موجود هنا: صوت قارئ رسمي فقط دائمًا.
      </Text>

      <Card>
        <Text style={[s.cardTitle, { fontSize: 16 * scale }]}>
          تسجيلاتك: {recordings.length} · {formatBytes(overridesTotalBytes(recordings))}
        </Text>
        <View style={s.row}>
          <View style={s.half}>
            <PrimaryButton label="📦 تصدير نسخة احتياطية" color={colors.orange} onPress={() => void doExport()} />
          </View>
          <View style={s.half}>
            {Platform.OS === 'web' ? (
              <PrimaryButton label="📥 استيراد نسخة" color={colors.sky} onPress={doImportWeb} />
            ) : (
              <Text style={[s.body, small]}>الاستيراد من ملف متاح في نسخة الويب حاليًا؛ التصدير يعمل هنا للمشاركة والحفظ.</Text>
            )}
          </View>
        </View>
        {recordings.length > 0 && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={confirmWipe ? 'تأكيد مسح كل تسجيلاتي' : 'مسح كل تسجيلاتي من هذا الجهاز'}
            onPress={() => void doWipe()}
            style={[s.dangerBtn, { minHeight: MIN_TOUCH }]}
          >
            <Text style={[s.dangerText, body]}>
              {confirmWipe ? '⚠️ اضغط مرة أخرى لتأكيد مسح كل تسجيلاتي' : '🗑️ مسح كل تسجيلاتي من هذا الجهاز'}
            </Text>
          </Pressable>
        )}
      </Card>

      {msg ? <Text accessibilityRole="alert" style={[s.msg, body]}>{msg}</Text> : null}
      {recorder.errorAr ? <Text accessibilityRole="alert" style={[s.msg, body]}>⚠️ {recorder.errorAr}</Text> : null}

      <Text style={[s.section, { fontSize: 17 * scale }]}>١) المادة</Text>
      <View style={s.chips}>
        {INDEX.subjects.map((sub) => (
          <Pressable
            key={sub.id}
            accessibilityRole="button"
            accessibilityLabel={`مادة ${sub.titleAr}`}
            onPress={() => pickSubject(sub.id)}
            style={[s.chip, sub.id === subjectId && s.chipOn, { minHeight: MIN_TOUCH }]}
          >
            <Text style={[s.chipText, body, sub.id === subjectId && s.chipTextOn]}>
              {sub.icon} {sub.titleAr} ({sub.lessons.length})
            </Text>
          </Pressable>
        ))}
      </View>

      <Text style={[s.section, { fontSize: 17 * scale }]}>٢) الدرس</Text>
      {subject?.lessons.map((l) => (
        <Pressable
          key={l.id}
          accessibilityRole="button"
          accessibilityLabel={`درس ${l.titleAr}`}
          onPress={() => pickLesson(l.id)}
          style={[s.rowBtn, l.id === lessonId && s.rowBtnOn, { minHeight: MIN_TOUCH }]}
        >
          <Text style={[s.rowText, body]}>
            {l.titleAr} · {l.elements.length} عنصرًا
            {recordedLessonIds.has(l.id) ? ` · 🎙️ ${FARISS_VOICE_LABEL_AR}` : ''}
          </Text>
        </Pressable>
      ))}

      {lesson && (
        <>
          <Text style={[s.section, { fontSize: 17 * scale }]}>٣) العنصر — {lesson.titleAr}</Text>
          <TextInput
            accessibilityLabel="بحث في عناصر الدرس"
            style={[s.search, { fontSize: 16 * scale }]}
            value={query}
            onChangeText={(v) => { setQuery(v); setShown(ELEMENT_PAGE); }}
            placeholder="🔎 ابحث في عناصر الدرس…"
            placeholderTextColor={colors.muted}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="العناصر بلا صوت جاهز أولًا"
            onPress={() => setNoClipFirst((v) => !v)}
            style={[s.chip, noClipFirst && s.chipOn, { minHeight: MIN_TOUCH, alignSelf: 'flex-start' }]}
          >
            <Text style={[s.chipText, body, noClipFirst && s.chipTextOn]}>
              {noClipFirst ? '✓ ' : ''}العناصر بلا صوت جاهز أولًا
            </Text>
          </Pressable>
          {elements.slice(0, shown).map((e) => {
            const key = overrideKeyForElement(e.t, e.l, e.c);
            const mine = key ? recordedByKey.has(key) : false;
            return (
              <Pressable
                key={`${e.i}-${e.t.slice(0, 24)}`}
                accessibilityRole="button"
                accessibilityLabel={`عنصر ${e.k}: ${e.t}`}
                onPress={() => pickElement(e.i)}
                style={[s.rowBtn, e.i === elementIdx && s.rowBtnOn, { minHeight: MIN_TOUCH }]}
              >
                <Text style={[s.rowText, body]}>{e.t}</Text>
                <Text style={[s.rowMeta, small]}>
                  {e.k} · {mine ? `🎙️ ${FARISS_VOICE_LABEL_AR}` : e.c ? 'له صوت جاهز' : 'لا صوت جاهز بعد — صوتك يكون الأول'}
                </Text>
              </Pressable>
            );
          })}
          {elements.length > shown && (
            <PrimaryButton
              label={`عرض المزيد (${elements.length - shown} متبقٍّ)`}
              color={colors.sky}
              onPress={() => setShown((v) => v + ELEMENT_PAGE)}
            />
          )}
          {elements.length === 0 && (
            <Text style={[s.body, body]}>لا عناصر مطابقة للبحث في هذا الدرس.</Text>
          )}
        </>
      )}

      {element && lesson && (
        <Card>
          <Text style={[s.cardTitle, { fontSize: 16 * scale }]}>
            {element.k} — {lesson.titleAr}
            {existing ? ` · 🎙️ ${FARISS_VOICE_LABEL_AR}` : ''}
          </Text>
          <Text style={[s.bigText, { fontSize: 24 * scale }]}>{element.t}</Text>

          {(existing || element.c) && (
            <PrimaryButton
              label={existing ? `🔊 سماع تسجيلي (${FARISS_VOICE_LABEL_AR})` : '🔊 سماع الصوت الحالي'}
              color={colors.sky}
              onPress={() => void listenCurrent()}
            />
          )}
          {!existing && !element.c && (
            <Text style={[s.body, body]}>لا صوت جاهز لهذا العنصر بعد — تسجيلك سيكون صوته الأول في الدرس.</Text>
          )}

          {recorder.phase === 'recording' ? (
            <>
              <Text accessibilityRole="alert" style={[s.recording, { fontSize: 18 * scale }]}>
                🔴 جارٍ التسجيل… {formatMs(recorder.elapsedMs)}
              </Text>
              <PrimaryButton label="⏹️ إيقاف التسجيل" color={colors.orange} onPress={() => void recorder.stop()} />
            </>
          ) : recorder.phase === 'preview' && recorder.take ? (
            <>
              <Text style={[s.body, body]}>
                لقطة جديدة: {formatMs(recorder.take.durationMs)} · {formatBytes(recorder.take.sizeBytes)} — اسمعها ثم اعتمدها أو أعد التسجيل.
              </Text>
              <PrimaryButton
                label="▶️ سماع اللقطة"
                color={colors.sky}
                onPress={() => void playUri(recorder.take!.previewUri)}
              />
              <PrimaryButton
                label={busy ? 'جارٍ الحفظ…' : `✅ اعتماد ${FARISS_VOICE_LABEL_AR} في الدرس`}
                color={colors.green}
                onPress={() => void attach()}
              />
              <PrimaryButton label="🔁 إعادة التسجيل" onPress={() => void recorder.start()} />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="تجاهل اللقطة"
                onPress={recorder.discardTake}
                style={[s.dangerBtn, { minHeight: MIN_TOUCH }]}
              >
                <Text style={[s.dangerText, body]}>تجاهل اللقطة</Text>
              </Pressable>
            </>
          ) : (
            <PrimaryButton
              label={existing ? '🎙️ إعادة تسجيل هذا العنصر بصوتي' : '🎙️ ابدأ التسجيل بصوتي'}
              color={colors.green}
              onPress={() => void recorder.start()}
            />
          )}

          {existing && recorder.phase !== 'recording' && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={confirmDelete ? 'تأكيد حذف تسجيلي لهذا العنصر' : 'حذف تسجيلي لهذا العنصر'}
              onPress={() => void removeExisting()}
              style={[s.dangerBtn, { minHeight: MIN_TOUCH }]}
            >
              <Text style={[s.dangerText, body]}>
                {confirmDelete ? '⚠️ اضغط مرة أخرى لتأكيد حذف تسجيلي' : '🗑️ حذف تسجيلي لهذا العنصر'}
              </Text>
            </Pressable>
          )}
        </Card>
      )}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing.md, gap: spacing.sm, paddingBottom: spacing.xl },
  body: { color: colors.text, lineHeight: 26 },
  msg: { color: colors.text, backgroundColor: colors.card, borderRadius: radii.card, padding: spacing.sm },
  section: { color: colors.text, fontWeight: '800', marginTop: spacing.md },
  cardTitle: { color: colors.text, fontWeight: '800' },
  bigText: { color: colors.text, fontWeight: '700', lineHeight: 40, marginVertical: spacing.sm },
  recording: { color: colors.orange, fontWeight: '800' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: {
    backgroundColor: colors.card, borderRadius: radii.chip,
    paddingHorizontal: spacing.md, justifyContent: 'center',
    borderWidth: 2, borderColor: colors.border ?? '#E5E7EB',
  },
  chipOn: { backgroundColor: colors.violet, borderColor: colors.violet },
  chipText: { color: colors.text, fontWeight: '700' },
  chipTextOn: { color: '#FFFFFF' },
  rowBtn: {
    backgroundColor: colors.card, borderRadius: radii.button,
    padding: spacing.sm, justifyContent: 'center',
    borderWidth: 2, borderColor: 'transparent',
  },
  rowBtnOn: { borderColor: colors.violet },
  rowText: { color: colors.text, fontWeight: '600' },
  rowMeta: { color: colors.muted },
  row: { flexDirection: 'row', gap: spacing.sm },
  half: { flex: 1 },
  search: {
    backgroundColor: colors.card, borderRadius: radii.button,
    padding: spacing.sm, color: colors.text, minHeight: MIN_TOUCH,
  },
  dangerBtn: { justifyContent: 'center', alignItems: 'center', padding: spacing.sm },
  dangerText: { color: colors.orange, fontWeight: '700' },
});
