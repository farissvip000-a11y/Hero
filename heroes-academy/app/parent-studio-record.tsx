// Audio Studio recording screen (AUDIO_STUDIO_DESIGN §4): one clip,
// big diacritized text, record/stop/listen/re-record, live level meter,
// multiple takes that are never auto-deleted, optional comparison with
// the current library clip (comparison only — never an approval).

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useAudioPlayer, useAudioPlayerStatus, useAudioRecorder, useAudioRecorderState } from 'expo-audio';
import { colors, radii, spacing, MIN_TOUCH } from '../src/theme/colors';
import { Card, PrimaryButton, ScreenHeader } from '../src/components/ui';
import { useTextScale, loadSpeak, logSpeakFailure } from '../src/components/hooks';
import ParentPinGate from '../src/components/ParentPinGate';
import {
  addTake,
  canRecord,
  deleteTake,
  getClipState,
  isLikelySilent,
  isSpotLetter,
  levelVerdict,
  maxDurationMs,
  meteringLevel,
  nextUnrecorded,
  selectTake,
  shouldAutoStop,
  type StudioTake,
} from '../src/engine/audioStudio';
import { deleteTakeFile, freeDiskBytes, persistTakeFile } from '../src/storage/audioStudioStore';
import {
  STUDIO_MANIFEST,
  STUDIO_RECORDING_OPTIONS,
  clipTitleAr,
  formatBytes,
  formatMs,
  setRecordingMode,
  useMicPermission,
  useStudioStore,
} from '../src/components/studio/useStudio';

export default function ParentStudioRecord() {
  return (
    <ParentPinGate title="🎙️ تسجيل مقطع" requireFreshAuth>
      <RecordBody />
    </ParentPinGate>
  );
}

function RecordBody() {
  const scale = useTextScale();
  const params = useLocalSearchParams<{ key?: string }>();
  const store = useStudioStore();
  const mic = useMicPermission();
  const clip = useMemo(
    () => STUDIO_MANIFEST.clips.find((c) => c.key === params.key) ?? null,
    [params.key],
  );

  const recorder = useAudioRecorder(STUDIO_RECORDING_OPTIONS);
  const recState = useAudioRecorderState(recorder, 100);
  const player = useAudioPlayer(null, 100);
  const playerStatus = useAudioPlayerStatus(player);

  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [extended, setExtended] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [playingTakeId, setPlayingTakeId] = useState<string | null>(null);
  const peakRef = useRef<number | null>(null);
  const stoppingRef = useRef(false);

  const cs = clip ? getClipState(store.state, clip.key) : null;

  useEffect(() => {
    if (recState.isRecording && typeof recState.metering === 'number') {
      peakRef.current = peakRef.current === null ? recState.metering : Math.max(peakRef.current, recState.metering);
    }
  }, [recState.isRecording, recState.metering]);

  const stopRecording = useCallback(async () => {
    if (!clip || stoppingRef.current) return;
    stoppingRef.current = true;
    setBusy(true);
    try {
      const durationMs = recState.durationMillis;
      await recorder.stop();
      await setRecordingMode(false);
      const uri = recorder.uri;
      if (!uri) {
        setMsg('لم ينتج التسجيل ملفًا — حاول مرة أخرى');
        return;
      }
      const takeNumber = (cs?.takes.length ?? 0) + 1;
      const persisted = await persistTakeFile(clip.key, takeNumber, uri);
      const peakDb = peakRef.current;
      const take: StudioTake = {
        id: `take-${takeNumber}-${Date.now()}`,
        uri: persisted.uri,
        durationMs: Math.max(0, Math.round(durationMs)),
        createdAt: new Date().toISOString(),
        peakDb,
        likelySilent: isLikelySilent(peakDb),
        sizeBytes: persisted.sizeBytes,
      };
      store.update(addTake(store.state, clip.key, take));
      setPlayingTakeId(null);
      setMsg(
        take.likelySilent
          ? '⚠️ تبدو هذه اللقطة صامتة تقريبًا (فحص مستوى فقط) — اسمعها أو أعد التسجيل أقرب للميكروفون'
          : 'تم حفظ اللقطة. اسمعها، واختر المعتمدة محليًا، ثم انتقل للتالي',
      );
    } catch {
      setMsg('تعذّر حفظ التسجيل — تحقق من إذن الميكروفون ومساحة الجهاز، ولقطاتك السابقة محفوظة');
    } finally {
      stoppingRef.current = false;
      setBusy(false);
      peakRef.current = null;
    }
  }, [clip, cs?.takes.length, recState.durationMillis, recorder, store]);

  useEffect(() => {
    if (clip && recState.isRecording && shouldAutoStop(clip, recState.durationMillis, extended)) {
      void stopRecording();
    }
  }, [clip, extended, recState.durationMillis, recState.isRecording, stopRecording]);

  useEffect(() => {
    if (playerStatus.didJustFinish) setPlayingTakeId(null);
  }, [playerStatus.didJustFinish]);

  async function startRecording() {
    if (!clip || busy) return;
    setMsg('');
    if (mic.permission !== 'granted') {
      const next = await mic.request();
      if (next !== 'granted') {
        setMsg('إذن الميكروفون مرفوض — فعّله من إعدادات الجهاز ثم أعد المحاولة');
        return;
      }
    }
    const gate = canRecord(store.state, await freeDiskBytes());
    if (!gate.ok) {
      setMsg(gate.errorAr ?? 'لا يمكن التسجيل الآن');
      return;
    }
    setBusy(true);
    try {
      player.pause();
      setPlayingTakeId(null);
      await setRecordingMode(true);
      await recorder.prepareToRecordAsync();
      peakRef.current = null;
      recorder.record();
    } catch {
      setMsg('تعذّر بدء التسجيل — تحقق من الميكروفون وحاول مرة أخرى');
      await setRecordingMode(false);
    } finally {
      setBusy(false);
    }
  }

  function playTake(take: StudioTake) {
    if (playingTakeId === take.id && playerStatus.playing) {
      player.pause();
      setPlayingTakeId(null);
      return;
    }
    player.replace({ uri: take.uri });
    player.play();
    setPlayingTakeId(take.id);
  }

  async function playCurrentLibraryClip() {
    if (!clip?.appKey) return;
    const speak = await loadSpeak().catch((e) => { logSpeakFailure('studio speak load failed: ' + (e instanceof Error ? e.message : String(e))); return null; });
    if (!speak) {
      setMsg('تعذّر تحميل مشغّل الصوت للمقارنة');
      return;
    }
    const ok = await speak.playClip(clip.appKey);
    if (!ok) setMsg('لا يوجد مقطع حالي في المكتبة لهذا المفتاح للمقارنة');
  }

  async function removeTake(take: StudioTake) {
    if (!clip) return;
    if (playingTakeId === take.id) {
      player.pause();
      setPlayingTakeId(null);
    }
    store.update(deleteTake(store.state, clip.key, take.id));
    await deleteTakeFile(take.uri);
    setConfirmDeleteId(null);
    setMsg('حُذفت اللقطة');
  }

  function saveAndNext() {
    if (!clip) return;
    const next = nextUnrecorded(STUDIO_MANIFEST, store.state, clip.order);
    if (next) router.replace(`/parent-studio-record?key=${next.key}` as never);
    else router.replace('/parent-studio' as never);
  }

  if (!store.loaded) {
    return (
      <ScrollView style={s.screen} contentContainerStyle={s.content}>
        <ScreenHeader title="🎙️ تسجيل مقطع" />
        <Text style={[s.body, { fontSize: 16 * scale }]}>جارٍ التحميل…</Text>
      </ScrollView>
    );
  }

  if (!clip || !cs) {
    return (
      <ScrollView style={s.screen} contentContainerStyle={s.content}>
        <ScreenHeader title="🎙️ تسجيل مقطع" />
        <Text style={[s.body, { fontSize: 16 * scale }]}>لم يُعثر على هذا المقطع في قائمة التسجيل.</Text>
        <PrimaryButton label="عودة للقائمة" onPress={() => router.replace('/parent-studio' as never)} />
      </ScrollView>
    );
  }

  const level = meteringLevel(recState.metering);
  const verdict = levelVerdict(peakRef.current);
  const recording = recState.isRecording;

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content}>
      <ScreenHeader title={`🎙️ ${clipTitleAr(clip)}`} />
      <Text style={[s.body, { fontSize: 14 * scale }]}>
        مقطع {clip.order} من 153{isSpotLetter(STUDIO_MANIFEST, clip) ? ' · حرف بقعة إلزامي ⭐' : ''}
        {clip.appKey ? ` · مفتاح المكتبة: ${clip.appKey}` : ' · كلمة حاملة للفحص'}
      </Text>

      <Card>
        <Text style={[s.bigText, { fontSize: 52 * scale }]}>{clip.recordText}</Text>
        {clip.carrierFrame ? (
          <Text style={[s.body, { fontSize: 16 * scale }]}>إطار النطق للمساعدة: {clip.carrierFrame} (سجّل النص الكبير فقط)</Text>
        ) : null}
        {clip.performance ? (
          <Text style={[s.body, { fontSize: 15 * scale }]}>طريقة الأداء: إنشاد بلحن دون موسيقى</Text>
        ) : null}
        {clip.durationRule ? (
          <Text style={[s.body, { fontSize: 15 * scale }]}>قاعدة المدة: المد أطول من الفتحة (نحو 1.6× على الأقل)</Text>
        ) : null}

        <View
          accessibilityRole="progressbar"
          accessibilityLabel="مستوى الصوت أثناء التسجيل"
          accessibilityValue={{ min: 0, max: 100, now: Math.round(level * 100) }}
          style={s.meterTrack}
        >
          <View style={[s.meterFill, { width: `${Math.round(level * 100)}%`, backgroundColor: level > 0.92 ? colors.danger : colors.green }]} />
        </View>
        <Text style={[s.body, { fontSize: 15 * scale }]}>
          {recording
            ? `⏺️ يسجّل… ${formatMs(recState.durationMillis)} (إيقاف تلقائي عند ${formatMs(maxDurationMs(clip))})`
            : `جاهز — الحد التلقائي ${formatMs(maxDurationMs(clip))}`}
        </Text>
        {recording && verdict === 'clipping' && (
          <Text style={[s.warn, { fontSize: 14 * scale }]}>⚠️ الصوت مرتفع جدًا (قمم قرب القصّ) — ابتعد قليلًا عن الميكروفون</Text>
        )}
        {recording && verdict === 'quiet' && (
          <Text style={[s.warn, { fontSize: 14 * scale }]}>⚠️ الصوت خافت — اقترب من الميكروفون</Text>
        )}

        {!recording ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="بدء التسجيل"
            style={[s.bigBtn, { backgroundColor: colors.danger }]}
            onPress={() => void startRecording()}
          >
            <Text style={s.bigBtnText}>● تسجيل</Text>
          </Pressable>
        ) : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="إيقاف التسجيل"
            style={[s.bigBtn, { backgroundColor: colors.text }]}
            onPress={() => void stopRecording()}
          >
            <Text style={s.bigBtnText}>■ إيقاف</Text>
          </Pressable>
        )}
        {clip.group === 'nasheed1' && (
          <PrimaryButton
            label={extended ? 'التمديد مفعّل — الإيقاف يدوي' : 'تمديد وقت النشيد (إيقاف يدوي)'}
            color={colors.sky}
            onPress={() => setExtended(!extended)}
          />
        )}
        {clip.appKey ? (
          <PrimaryButton label="🔊 اسمع المقطع الحالي في المكتبة (للمقارنة فقط)" color={colors.muted} onPress={() => void playCurrentLibraryClip()} />
        ) : null}
        {msg ? (
          <Text accessibilityRole="alert" style={[s.body, { fontSize: 15 * scale }]}>{msg}</Text>
        ) : null}
      </Card>

      <Card>
        <Text style={[s.cardTitle, { fontSize: 17 * scale }]}>اللقطات ({cs.takes.length})</Text>
        {cs.takes.length === 0 && (
          <Text style={[s.body, { fontSize: 15 * scale }]}>لا لقطات بعد — اضغط «تسجيل» واقرأ النص الكبير بصوت واضح.</Text>
        )}
        {cs.takes.map((take, i) => {
          const selected = cs.selectedTakeId === take.id;
          const playing = playingTakeId === take.id && playerStatus.playing;
          return (
            <View key={take.id} style={s.takeRow}>
              <Text style={[s.body, { fontSize: 15 * scale }]}>
                لقطة {i + 1} · {formatMs(take.durationMs)}
                {take.sizeBytes ? ` · ${formatBytes(take.sizeBytes)}` : ''}
                {take.likelySilent ? ' · ⚠️ تبدو صامتة' : ''}
                {selected ? ' · ✅ المختارة' : ''}
              </Text>
              <View style={s.row}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={playing ? `إيقاف لقطة ${i + 1}` : `سماع لقطة ${i + 1}`}
                  style={[s.smallBtn, { backgroundColor: colors.sky }]}
                  onPress={() => playTake(take)}
                >
                  <Text style={s.smallBtnText}>{playing ? '⏸️ إيقاف' : '▶ سماع'}</Text>
                </Pressable>
                {!selected && (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`اختيار لقطة ${i + 1} كمعتمدة محليًا`}
                    style={[s.smallBtn, { backgroundColor: colors.green }]}
                    onPress={() => store.update(selectTake(store.state, clip.key, take.id))}
                  >
                    <Text style={s.smallBtnText}>اختيارها</Text>
                  </Pressable>
                )}
                {confirmDeleteId === take.id ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`تأكيد حذف لقطة ${i + 1}`}
                    style={[s.smallBtn, { backgroundColor: colors.danger }]}
                    onPress={() => void removeTake(take)}
                  >
                    <Text style={s.smallBtnText}>تأكيد الحذف</Text>
                  </Pressable>
                ) : (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`حذف لقطة ${i + 1}`}
                    style={[s.smallBtn, { backgroundColor: colors.muted }]}
                    onPress={() => setConfirmDeleteId(take.id)}
                  >
                    <Text style={s.smallBtnText}>حذف</Text>
                  </Pressable>
                )}
              </View>
            </View>
          );
        })}
        <Text style={[s.body, { fontSize: 13 * scale }]}>
          اللقطة المختارة حالتها «أعيد تسجيلها» بانتظار سماعك واعتمادك في شاشة الاعتمادات — لا تعمل في درس الطفل قبل اعتمادك ودمج التصدير.
        </Text>
      </Card>

      <View style={s.row}>
        <View style={s.half}>
          <PrimaryButton label="حفظ والتالي ⏭️" color={colors.green} onPress={saveAndNext} />
        </View>
        <View style={s.half}>
          <PrimaryButton label="القائمة" color={colors.violet} onPress={() => router.replace('/parent-studio' as never)} />
        </View>
      </View>
      {busy && <Text style={[s.body, { fontSize: 14 * scale }]}>جارٍ الحفظ…</Text>}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing.lg, gap: spacing.md },
  body: { color: colors.text, lineHeight: 23 },
  warn: { color: colors.orange, fontWeight: '700', lineHeight: 22 },
  cardTitle: { color: colors.text, fontWeight: '800' },
  bigText: { color: colors.text, fontWeight: '800', textAlign: 'center', lineHeight: 72 },
  meterTrack: { height: 16, borderRadius: radii.chip, backgroundColor: colors.border, overflow: 'hidden' },
  meterFill: { height: '100%' },
  bigBtn: { minHeight: 64, borderRadius: radii.button, alignItems: 'center', justifyContent: 'center', padding: spacing.md },
  bigBtnText: { color: '#fff', fontWeight: '800', fontSize: 20 },
  takeRow: { gap: spacing.xs, paddingVertical: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.border },
  row: { flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' },
  half: { flex: 1 },
  smallBtn: { minHeight: 56, flexGrow: 1, borderRadius: radii.button, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.md },
  smallBtnText: { color: '#fff', fontWeight: '800' },
});
