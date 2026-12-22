// Audio Studio queue (AUDIO_STUDIO_DESIGN §3): the 153-clip recording
// queue behind the parent PIN. Fariss records his own voice here; the
// child never sees this screen and no child screen links to it.

import { useMemo, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { colors, radii, spacing, MIN_TOUCH } from '../src/theme/colors';
import { Card, PrimaryButton, ScreenHeader } from '../src/components/ui';
import { useTextScale } from '../src/components/hooks';
import ParentPinGate from '../src/components/ParentPinGate';
import {
  buildBatches,
  getClipState,
  isSpotLetter,
  nextUnrecorded,
  queueProgress,
  searchClips,
  storageStatus,
  type StudioClip,
} from '../src/engine/audioStudio';
import { exportStudioPackage, markExported } from '../src/storage/audioStudioStore';
import {
  MANIFEST_CHECK,
  STUDIO_MANIFEST,
  clipTitleAr,
  formatBytes,
  useMicPermission,
  useStudioStore,
} from '../src/components/studio/useStudio';

const STATUS_LABEL: Record<string, string> = {
  unrecorded: 'غير مسجل',
  recorded: 'مسجل',
  'needs-redo': 'يحتاج إعادة',
  exported: 'مصدّر',
};

export default function ParentStudio() {
  return (
    <ParentPinGate title="🎙️ استوديو الصوت" requireFreshAuth>
      <StudioQueueBody />
    </ParentPinGate>
  );
}

function StudioQueueBody() {
  const scale = useTextScale();
  const store = useStudioStore();
  const mic = useMicPermission();
  const [query, setQuery] = useState('');
  const [openBatch, setOpenBatch] = useState<string | null>('harakat-1');
  const [showTips, setShowTips] = useState(true);
  const [exportMsg, setExportMsg] = useState('');
  const [exporting, setExporting] = useState(false);

  const batches = useMemo(() => buildBatches(STUDIO_MANIFEST), []);
  const progress = useMemo(() => queueProgress(STUDIO_MANIFEST, store.state), [store.state]);
  const storage = useMemo(() => storageStatus(store.state), [store.state]);
  const searchResults = useMemo(
    () => (query.trim() ? searchClips(STUDIO_MANIFEST, query) : null),
    [query],
  );

  function openRecord(clip: StudioClip) {
    router.push(`/parent-studio-record?key=${clip.key}` as never);
  }

  function goNext() {
    const next = nextUnrecorded(STUDIO_MANIFEST, store.state);
    if (next) openRecord(next);
  }

  async function doExport() {
    setExporting(true);
    setExportMsg('');
    const outcome = await exportStudioPackage(STUDIO_MANIFEST, store.state);
    setExporting(false);
    if (outcome.ok && outcome.exported) {
      store.update(markExported(store.state, outcome.exported));
      setExportMsg(
        `تم إنشاء حزمة التصدير (${outcome.exported.clips.length} مقطعًا). الملفات بأسماء مفاتيح العينة جاهزة للاستقبال دون إعادة تسمية.${outcome.savedPath ? ` حُفظت في: ${outcome.savedPath}` : ''}`,
      );
    } else {
      setExportMsg(outcome.errorAr ?? 'تعذّر التصدير');
    }
  }

  if (!store.loaded) {
    return (
      <ScrollView style={s.screen} contentContainerStyle={s.content}>
        <ScreenHeader title="🎙️ استوديو الصوت" />
        <Text style={[s.body, { fontSize: 16 * scale }]}>جارٍ تحميل قائمة التسجيل…</Text>
      </ScrollView>
    );
  }

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content}>
      <ScreenHeader title="🎙️ استوديو الصوت" />
      <Text style={[s.body, { fontSize: 15 * scale }]}>
        سجّل المقاطع بصوتك من هاتفك. كل مقطع يبقى «قيد المراجعة» حتى تسمعه وتعتمده بنفسك — لا اعتماد آلي أبدًا، ولا صوت يعمل في درس الطفل قبل اعتمادك ودمج التصدير.
      </Text>

      {!MANIFEST_CHECK.ok && (
        <Card>
          <Text style={[s.warn, { fontSize: 15 * scale }]}>
            ⚠️ مشكلة في قائمة المقاطع: {MANIFEST_CHECK.problems.join('؛ ')}
          </Text>
        </Card>
      )}

      {mic.permission !== 'granted' && (
        <Card>
          <Text style={[s.cardTitle, { fontSize: 17 * scale }]}>🎤 إذن الميكروفون</Text>
          <Text style={[s.body, { fontSize: 15 * scale }]}>
            يحتاج الاستوديو إلى الميكروفون للتسجيل. يُطلب الإذن هنا فقط داخل الاستوديو، ولا يُطلب من أي شاشة للطفل.
            {mic.permission === 'denied' ? ' الإذن مرفوض حاليًا — فعّله من إعدادات الجهاز أو أعد الطلب.' : ''}
          </Text>
          <PrimaryButton label="السماح بالميكروفون" onPress={() => void mic.request()} />
        </Card>
      )}

      {showTips && (
        <Card>
          <Text style={[s.cardTitle, { fontSize: 17 * scale }]}>💡 قبل أن تبدأ</Text>
          <Text style={[s.body, { fontSize: 15 * scale }]}>
            غرفة هادئة، الهاتف على مسافة ثابتة نحو 20سم من فمك، وضع الطيران لتجنب المقاطعات، وسجّل مقطعًا تجريبيًا واسمعه أولًا. أزرار التسجيل كبيرة وتعمل بيد واحدة.
          </Text>
          <PrimaryButton label="فهمت" color={colors.green} onPress={() => setShowTips(false)} />
        </Card>
      )}

      <Card>
        <Text style={[s.cardTitle, { fontSize: 17 * scale }]}>🎙️ سجّل بصوتك لأي درس</Text>
        <Text style={[s.body, { fontSize: 15 * scale }]}>
          اختر أي مادة ودرس وعنصر وسجّل بصوتك — يعمل فورًا في الدرس «بصوت فارس» فوق أي صوت آخر،
          مع نسخة احتياطية واحدة للتصدير والاستيراد. القرآن مستبعد: قارئ رسمي فقط.
        </Text>
        <PrimaryButton
          label="🎙️ فتح تسجيل الدروس بصوتي"
          color={colors.green}
          onPress={() => router.push('/parent-studio-lesson' as never)}
        />
      </Card>

      <Card>
        <Text style={[s.cardTitle, { fontSize: 17 * scale }]}>
          التقدم: {progress.recorded} من {progress.total} مقطعًا
        </Text>
        <View
          accessibilityRole="progressbar"
          accessibilityLabel={`تقدم التسجيل ${progress.recorded} من ${progress.total}`}
          accessibilityValue={{ min: 0, max: 100, now: Math.round(progress.percent) }}
          style={s.barTrack}
        >
          <View style={[s.barFill, { width: `${Math.min(100, progress.percent)}%` }]} />
        </View>
        <Text style={[s.body, { fontSize: 14 * scale }]}>
          بانتظار اعتمادك بالسماع: {progress.awaitingApproval} · معتمد محليًا: {progress.approved} · يحتاج إعادة: {progress.needsRedo}
        </Text>
        <PrimaryButton label="⏭️ التالي غير المسجل" onPress={goNext} />
        <View style={s.row}>
          <View style={s.half}>
            <PrimaryButton
              label="✅ الاعتمادات"
              color={colors.green}
              onPress={() => router.push('/parent-studio-approvals' as never)}
            />
          </View>
          <View style={s.half}>
            <PrimaryButton
              label="⏱️ توقيت الكلمات"
              color={colors.sky}
              onPress={() => router.push('/parent-studio-timing' as never)}
            />
          </View>
        </View>
      </Card>

      <Card>
        <Text style={[s.cardTitle, { fontSize: 17 * scale }]}>💾 التخزين المحلي</Text>
        <Text style={[s.body, { fontSize: 14 * scale }]}>
          المستخدم: {formatBytes(storage.totalBytes)} من {formatBytes(storage.capBytes)} ({storage.percent.toFixed(1)}٪)
          {storage.level === 'warn' ? ' — اقتربت من السقف: احذف لقطات غير مختارة أو صدّر ثم احذف.' : ''}
          {storage.level === 'full' ? ' — امتلأت المساحة: احذف لقطات غير مختارة للمتابعة.' : ''}
        </Text>
        <Text style={[s.body, { fontSize: 14 * scale }]}>لقطات غير مختارة: {storage.unselectedTakes}</Text>
        {Platform.OS === 'web' && (
          <Text style={[s.body, { fontSize: 14 * scale }]}>
            تسجيلات «سجّل بصوتك لأي درس» على الويب تُحفظ في IndexedDB وتبقى بعد إغلاق المتصفح والتحديثات.
          </Text>
        )}
        <PrimaryButton label={exporting ? 'جارٍ التصدير…' : '📦 تصدير حزمة التسجيلات (ZIP)'} color={colors.orange} onPress={() => void doExport()} />
        {exportMsg ? (
          <Text accessibilityRole="alert" style={[s.body, { fontSize: 14 * scale }]}>{exportMsg}</Text>
        ) : null}
      </Card>

      <TextInput
        accessibilityLabel="بحث بالحرف أو اسم الحرف"
        style={[s.search, { fontSize: 16 * scale }]}
        value={query}
        onChangeText={setQuery}
        placeholder="🔎 ابحث بحرف أو اسم حرف…"
        placeholderTextColor={colors.muted}
      />

      {searchResults ? (
        <Card>
          <Text style={[s.cardTitle, { fontSize: 16 * scale }]}>نتائج البحث ({searchResults.length})</Text>
          {searchResults.map((c) => (
            <ClipRow key={c.key} clip={c} state={store.state} scale={scale} onPress={() => openRecord(c)} />
          ))}
        </Card>
      ) : (
        batches.map((batch) => {
          const done = batch.clips.filter((c) => getClipState(store.state, c.key).selectedTakeId).length;
          const open = openBatch === batch.id;
          return (
            <Card key={batch.id}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${batch.titleAr} — ${done} من ${batch.clips.length} مسجل`}
                accessibilityHint={open ? 'اضغط لطي الدفعة' : 'اضغط لفتح الدفعة'}
                style={s.batchHead}
                onPress={() => setOpenBatch(open ? null : batch.id)}
              >
                <Text style={[s.cardTitle, { fontSize: 16 * scale }]}>
                  {open ? '▾' : '▸'} {batch.titleAr}
                </Text>
                <Text style={[s.body, { fontSize: 14 * scale }]}>{done}/{batch.clips.length}</Text>
              </Pressable>
              {open &&
                batch.clips.map((c) => (
                  <ClipRow key={c.key} clip={c} state={store.state} scale={scale} onPress={() => openRecord(c)} />
                ))}
            </Card>
          );
        })
      )}
    </ScrollView>
  );
}

function ClipRow({
  clip,
  state,
  scale,
  onPress,
}: {
  clip: StudioClip;
  state: Parameters<typeof getClipState>[0];
  scale: number;
  onPress: () => void;
}) {
  const cs = getClipState(state, clip.key);
  const spot = isSpotLetter(STUDIO_MANIFEST, clip);
  const reviewLabel =
    cs.reviewState === 'approved'
      ? '✅ معتمد محليًا'
      : cs.reviewState === 're-recorded'
        ? '🎧 بانتظار سماعك'
        : cs.reviewState === 'needs-correction'
          ? '↺ يحتاج تصحيحًا'
          : STATUS_LABEL[cs.status];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${clipTitleAr(clip)} — ${reviewLabel}`}
      accessibilityHint="يفتح شاشة تسجيل هذا المقطع"
      style={s.clipRow}
      onPress={onPress}
    >
      <Text style={[s.clipText, { fontSize: 22 * scale }]}>
        {clip.recordText}
        {spot ? ' ⭐' : ''}
      </Text>
      <Text style={[s.body, { fontSize: 13 * scale }]}>
        {clipTitleAr(clip)} · {reviewLabel}
        {cs.takes.length ? ` · ${cs.takes.length} لقطة` : ''}
      </Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing.lg, gap: spacing.md },
  body: { color: colors.text, lineHeight: 23 },
  warn: { color: colors.danger, fontWeight: '700', lineHeight: 23 },
  cardTitle: { color: colors.text, fontWeight: '800' },
  barTrack: { height: 12, borderRadius: radii.chip, backgroundColor: colors.border, overflow: 'hidden' },
  barFill: { height: '100%', backgroundColor: colors.green },
  row: { flexDirection: 'row', gap: spacing.sm },
  half: { flex: 1 },
  search: {
    minHeight: MIN_TOUCH,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.button,
    paddingHorizontal: spacing.md,
    color: colors.text,
    backgroundColor: colors.card,
    textAlign: 'right',
  },
  batchHead: { minHeight: MIN_TOUCH, justifyContent: 'center', gap: spacing.xs },
  clipRow: {
    minHeight: MIN_TOUCH,
    justifyContent: 'center',
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    gap: spacing.xs,
  },
  clipText: { color: colors.text, fontWeight: '800', textAlign: 'right' },
});
