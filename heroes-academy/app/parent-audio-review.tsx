// In-app human audio review (round 4, prompt 1).
// The reviewer listens to every core clip, compares it with the expected
// text, and records a verdict. Nothing counts as approved until a human
// has listened here. Verdicts persist locally (ha.audioReview.v1) and the
// rejected/needs-fix queue can be shared as an Arabic report or JSON.

import { useEffect, useMemo, useState } from 'react';
import { View, Text, TextInput, StyleSheet, ScrollView, Share, Pressable } from 'react-native';
import { colors, radii, spacing, MIN_TOUCH } from '../src/theme/colors';
import { ScreenHeader, PrimaryButton, Card } from '../src/components/ui';
import { useTextScale } from '../src/components/hooks';
import ParentPinGate from '../src/components/ParentPinGate';
import { playClip } from '../src/audio/speak';
import {
  applyRegenerated,
  applyVerdict,
  effectiveVerdict,
  exportArabicReport,
  exportRejectedJson,
  getReview,
  groupProgress,
  groupsByPriority,
  mergeWithBundled,
  nextUnreviewed,
  nextVoiceSample,
  normalizeRegeneratedData,
  pronunciationCard,
  totalProgress,
  voiceQualitySummary,
  REASON_LABELS_AR,
  VERDICT_LABELS_AR,
  type QueuePosition,
  type ReviewGroup,
  type ReviewReason,
  type ReviewState,
  type ReviewVerdict,
} from '../src/engine/audioReview';
import { loadAudioReview, saveAudioReview } from '../src/storage/audioReviewStore';
import groupsData from '../src/audio/review-groups.json';
import bundledData from '../src/audio/review-status.json';
import regeneratedData from '../src/audio/regenerated-clips.json';

// Regenerated clips (e.g. re-synthesized harakat) reset to pending and
// jump their group queue — see effectiveVerdict in the engine.
const GROUPS = applyRegenerated(
  (groupsData as { groups: ReviewGroup[] }).groups,
  normalizeRegeneratedData(regeneratedData),
);
const BUNDLED = (bundledData as { exceptions: Record<string, string> }).exceptions ?? {};
const REASONS = Object.keys(REASON_LABELS_AR) as ReviewReason[];

function ProgressBar({ percent, label }: { percent: number; label: string }) {
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(percent) }}
      style={s.barTrack}
    >
      <View style={[s.barFill, { width: `${Math.min(100, Math.max(0, percent))}%` }]} />
    </View>
  );
}

export default function ParentAudioReview() {
  return (
    <ParentPinGate title="مراجعة الصوت">
      <AudioReviewBody />
    </ParentPinGate>
  );
}

function AudioReviewBody() {
  const scale = useTextScale();
  const [reviews, setReviews] = useState<ReviewState>({});
  const [reviewer, setReviewer] = useState('');
  const [loaded, setLoaded] = useState(false);
  const [pos, setPos] = useState<QueuePosition | null>(null);
  const [mode, setMode] = useState<'priority' | string>('priority');
  const [pendingVerdict, setPendingVerdict] = useState<'needs-fix' | 'rejected' | null>(null);
  const [reason, setReason] = useState<ReviewReason | null>(null);
  const [note, setNote] = useState('');
  const [playMsg, setPlayMsg] = useState('');
  const [sessionCounts, setSessionCounts] = useState({ approved: 0, needsFix: 0, rejected: 0 });
  const [showJson, setShowJson] = useState(false);

  useEffect(() => {
    (async () => {
      const saved = await loadAudioReview();
      setReviews(mergeWithBundled(saved.reviews, BUNDLED));
      setReviewer(saved.reviewer);
      setLoaded(true);
    })();
  }, []);

  const total = useMemo(() => totalProgress(GROUPS, reviews), [reviews]);
  const voiceSummary = useMemo(() => voiceQualitySummary(GROUPS, reviews), [reviews]);
  const currentGroup = pos ? GROUPS[pos.groupIndex] : null;
  const currentReview = pos ? getReview(reviews, pos.clip.key) : null;
  const currentEffective = pos ? effectiveVerdict(reviews, pos.clip) : null;
  const card = pos ? pronunciationCard(pos.clip) : null;

  async function persist(next: ReviewState, name = reviewer) {
    setReviews(next);
    await saveAudioReview(next, name);
  }

  function openQueue(nextMode: 'priority' | 'voice-sample' | string) {
    const next = nextMode === 'voice-sample'
      ? nextVoiceSample(GROUPS, reviews)
      : nextUnreviewed(GROUPS, reviews, {
          groupId: nextMode === 'priority' ? undefined : nextMode,
        });
    setMode(nextMode);
    setPendingVerdict(null);
    setReason(null);
    setNote('');
    setPlayMsg('');
    setPos(next);
    if (next) void play(next.clip.key);
  }

  async function play(key: string) {
    const ok = await playClip(key);
    setPlayMsg(ok ? '' : '⚠️ لم يُشغَّل المقطع (ملف مفقود أو خطأ تشغيل) — سجّله كمرفوض إن تأكد الغياب.');
  }

  function advance(from: QueuePosition, state: ReviewState) {
    const next = mode === 'voice-sample'
      ? nextVoiceSample(GROUPS, state, from.clip.key)
      : nextUnreviewed(GROUPS, state, {
          groupId: mode === 'priority' ? undefined : mode,
          afterKey: from.clip.key,
        });
    setPendingVerdict(null);
    setReason(null);
    setNote('');
    setPos(next);
    if (next) void play(next.clip.key);
  }

  async function record(verdict: ReviewVerdict, withReason: ReviewReason | null, withNote: string) {
    if (!pos) return;
    const next = applyVerdict(reviews, pos.clip.key, verdict, {
      reason: withReason,
      note: withNote,
      reviewer,
    });
    setSessionCounts((c) => ({
      approved: c.approved + (verdict === 'approved' ? 1 : 0),
      needsFix: c.needsFix + (verdict === 'needs-fix' ? 1 : 0),
      rejected: c.rejected + (verdict === 'rejected' ? 1 : 0),
    }));
    await persist(next);
    advance(pos, next);
  }

  async function shareArabic() {
    await Share.share({ message: exportArabicReport(GROUPS, reviews, { reviewer }) });
  }

  async function shareJson() {
    await Share.share({ message: exportRejectedJson(GROUPS, reviews) });
  }

  if (!loaded) {
    return (
      <ScrollView style={s.screen} contentContainerStyle={s.content}>
        <ScreenHeader title="مراجعة الصوت" />
        <Text style={[s.body, { fontSize: 16 * scale }]}>جارٍ التحميل…</Text>
      </ScrollView>
    );
  }

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content}>
      <ScreenHeader title="🎧 مراجعة الصوت البشرية" />
      <Card>
        <Text style={[s.body, { fontSize: 15 * scale }]}>
          استمع لكل مقطع كاملًا وقارنه بالنص المتوقع. لا يُعتمد أي مقطع لم يسمعه إنسان.
          {'\n'}رُوجع {total.reviewed} من {total.total} ({total.percentReviewed}%) — مقبول {total.approved}،
          يحتاج تعديلًا {total.needsFix}، مرفوض {total.rejected}.
        </Text>
        <ProgressBar percent={total.percentReviewed} label={`تقدم المراجعة الكلي ${total.percentReviewed}%`} />
        <Text style={[s.label, { fontSize: 14 * scale }]}>اسم المراجع أو رمزه:</Text>
        <TextInput
          accessibilityLabel="اسم المراجع أو رمزه"
          style={[s.input, { fontSize: 16 * scale }]}
          value={reviewer}
          onChangeText={(v) => {
            setReviewer(v);
            void saveAudioReview(reviews, v);
          }}
          placeholder="مثال: مراجع ١"
          placeholderTextColor={colors.muted}
        />
        <Text style={[s.body, { fontSize: 14 * scale }]}>
          جلسة اليوم: مقبول {sessionCounts.approved} — تعديل {sessionCounts.needsFix} — مرفوض {sessionCounts.rejected}
        </Text>
      </Card>

      {pos && currentGroup && currentReview ? (
        <Card>
          <Text style={[s.cardTitle, { fontSize: 17 * scale }]}>
            {currentGroup.titleAr} — مقطع {pos.clipIndex + 1} من {currentGroup.clips.length}
          </Text>
          <Text style={[s.muted, { fontSize: 13 * scale }]}>
            المفتاح: {pos.clip.key} — الحالة الحالية: {currentEffective ? VERDICT_LABELS_AR[currentEffective] : ''}
            {mode === 'priority' ? ' — وضع الأولوية: الحروف مع الحركات أولًا' : ''}
            {mode === 'voice-sample' ? ' — عيّنة جودة الصوت: قيّم الصوت نفسه' : ''}
          </Text>
          {pos.clip.regenerated ? (
            <Text accessibilityLabel="هذا المقطع أعيد توليده ويحتاج سماعًا جديدًا" style={[s.badge, { fontSize: 14 * scale }]}>
              ♻️ أعيد توليده — يحتاج سماع
            </Text>
          ) : null}
          <View style={s.pronRow}>
            <View style={s.pronText}>
              <Text
                accessibilityLabel={`النطق المتوقع بالتشكيل: ${card?.diacritized ?? pos.clip.expectedText}`}
                style={[s.diacritized, { fontSize: 44 * scale }]}
              >
                {card?.diacritized ?? pos.clip.expectedText}
              </Text>
              {card?.letterName ? (
                <Text style={[s.muted, { fontSize: 15 * scale }]}>الحرف: {card.letterName}</Text>
              ) : null}
              <Text
                accessibilityLabel={`النص المتوقع: ${pos.clip.expectedText}`}
                style={[s.expected, { fontSize: 18 * scale }]}
              >
                «{pos.clip.expectedText}»
              </Text>
            </View>
          </View>
          {playMsg ? (
            <Text accessibilityRole="alert" style={[s.warn, { fontSize: 14 * scale }]}>{playMsg}</Text>
          ) : null}
          <PrimaryButton
            label="▶ تشغيل المقطع"
            onPress={() => void play(pos.clip.key)}
            accessibilityLabel={`تشغيل المقطع ${pos.clip.key}`}
          />
          {pendingVerdict === null ? (
            <View style={s.row}>
              <Pressable
                accessibilityLabel="اعتماد المقطع كمقبول"
                accessibilityRole="button"
                style={[s.verdictBtn, { backgroundColor: colors.green }]}
                onPress={() => void record('approved', null, '')}
              >
                <Text style={[s.verdictText, { fontSize: 16 * scale }]}>✅ مقبول</Text>
              </Pressable>
              <Pressable
                accessibilityLabel="المقطع يحتاج تعديلًا"
                accessibilityRole="button"
                style={[s.verdictBtn, { backgroundColor: colors.orange }]}
                onPress={() => setPendingVerdict('needs-fix')}
              >
                <Text style={[s.verdictText, { fontSize: 16 * scale }]}>🛠 يحتاج تعديلًا</Text>
              </Pressable>
              <Pressable
                accessibilityLabel="رفض المقطع"
                accessibilityRole="button"
                style={[s.verdictBtn, { backgroundColor: colors.danger }]}
                onPress={() => setPendingVerdict('rejected')}
              >
                <Text style={[s.verdictText, { fontSize: 16 * scale }]}>⛔ مرفوض</Text>
              </Pressable>
            </View>
          ) : (
            <View style={s.gap}>
              <Text style={[s.label, { fontSize: 15 * scale }]}>
                سبب {pendingVerdict === 'rejected' ? 'الرفض' : 'طلب التعديل'}:
              </Text>
              <View style={s.chips}>
                {REASONS.map((r) => (
                  <Pressable
                    key={r}
                    accessibilityLabel={`السبب: ${REASON_LABELS_AR[r]}`}
                    accessibilityRole="button"
                    accessibilityState={{ selected: reason === r }}
                    style={[s.chip, reason === r && s.chipSelected]}
                    onPress={() => setReason(r)}
                  >
                    <Text style={[s.chipText, { fontSize: 15 * scale }, reason === r && s.chipTextSelected]}>
                      {REASON_LABELS_AR[r]}
                    </Text>
                  </Pressable>
                ))}
              </View>
              <TextInput
                accessibilityLabel="ملاحظة حرة عن المقطع"
                style={[s.input, { fontSize: 15 * scale }]}
                value={note}
                onChangeText={setNote}
                placeholder="ملاحظة (اختياري): مثال — الضاد نُطقت دالًا"
                placeholderTextColor={colors.muted}
              />
              <View style={s.row}>
                <Pressable
                  accessibilityLabel="تأكيد الحكم والانتقال للمقطع التالي"
                  accessibilityRole="button"
                  style={[s.verdictBtn, { backgroundColor: colors.violet }]}
                  onPress={() => void record(pendingVerdict, reason, note)}
                >
                  <Text style={[s.verdictText, { fontSize: 16 * scale }]}>تأكيد وانتقال</Text>
                </Pressable>
                <Pressable
                  accessibilityLabel="إلغاء الحكم الحالي"
                  accessibilityRole="button"
                  style={[s.verdictBtn, { backgroundColor: colors.muted }]}
                  onPress={() => setPendingVerdict(null)}
                >
                  <Text style={[s.verdictText, { fontSize: 16 * scale }]}>إلغاء</Text>
                </Pressable>
              </View>
            </View>
          )}
          <View style={s.row}>
            <Pressable
              accessibilityLabel="تخطي هذا المقطع مؤقتًا"
              accessibilityRole="button"
              style={s.smallBtn}
              onPress={() => advance(pos, reviews)}
            >
              <Text style={[s.smallBtnText, { fontSize: 15 * scale }]}>⏭ تخطي</Text>
            </Pressable>
            <Pressable
              accessibilityLabel="العودة إلى قائمة المجموعات"
              accessibilityRole="button"
              style={s.smallBtn}
              onPress={() => setPos(null)}
            >
              <Text style={[s.smallBtnText, { fontSize: 15 * scale }]}>📋 المجموعات</Text>
            </Pressable>
          </View>
        </Card>
      ) : (
        <>
        <Card>
          <Text style={[s.cardTitle, { fontSize: 17 * scale }]}>🎙️ عيّنة جودة الصوت أولًا</Text>
          <Text style={[s.body, { fontSize: 14 * scale }]}>
            قيّم الصوت نفسه قبل مراجعة كل مقطع: عيّنة قصيرة ممثلة من كل مجموعة.
            إن كان الصوت ضعيفًا أو غير مناسب لطفل، علّمه «صوت ضعيف/غير مناسب لطفل» —
            فقد تتبع ذلك إعادة توليد بصوت آخر، ولا فائدة من مراجعة نطق مقاطع ستُستبدل.
            {voiceSummary.sampled > 0
              ? ` حتى الآن: ${voiceSummary.weakVoice} من ${voiceSummary.sampled} مقطعًا مُراجَعًا صوته ضعيف (${voiceSummary.weakVoicePercent}%).`
              : ''}
          </Text>
          <PrimaryButton
            label="🎙️ ابدأ عيّنة جودة الصوت"
            onPress={() => openQueue('voice-sample')}
            accessibilityLabel="بدء عينة جودة الصوت: مقاطع ممثلة من كل مجموعة"
          />
        </Card>
        <Card>
          <Text style={[s.cardTitle, { fontSize: 17 * scale }]}>ابدأ بالأهم: الحروف مع الحركات</Text>
          <Text style={[s.body, { fontSize: 14 * scale }]}>
            أخطر خطأ صوتي هو نبرة الحرف مع الحركة، لذا تبدأ قائمة الأولوية بمقاطع الحركات،
            ثم أصوات الحروف، ثم المدود، ثم بقية المجموعات. المقاطع المعاد توليدها تتقدم قائمتها.
          </Text>
          <PrimaryButton
            label="▶ ابدأ بالأهم: الحروف مع الحركات"
            onPress={() => openQueue('priority')}
            accessibilityLabel="بدء مراجعة الأولوية: الحروف مع الحركات أولًا"
          />
        </Card>
        <Card>
          <Text style={[s.cardTitle, { fontSize: 17 * scale }]}>مجموعات المراجعة</Text>
          {groupsByPriority(GROUPS).map((g) => {
            const p = groupProgress(g, reviews);
            return (
              <Pressable
                key={g.id}
                accessibilityLabel={`${g.titleAr}: رُوجع ${p.reviewed} من ${p.total}`}
                accessibilityHint={p.pending === 0 ? 'اكتملت مراجعة هذه المجموعة' : 'اضغط لبدء مراجعة هذه المجموعة'}
                accessibilityRole="button"
                style={s.groupRow}
                onPress={() => openQueue(g.id)}
              >
                <Text style={[s.body, { fontSize: 15 * scale }]}>
                  {g.titleAr} — {p.reviewed}/{p.total} ({p.percentReviewed}%)
                  {p.pending === 0 ? ' ✅ اكتملت' : ''}
                </Text>
                <ProgressBar percent={p.percentReviewed} label={`تقدم ${g.titleAr}`} />
                <Text style={[s.muted, { fontSize: 13 * scale }]}>
                  مقبول {p.approved} — تعديل {p.needsFix} — مرفوض {p.rejected} — متبقٍ {p.pending}
                </Text>
              </Pressable>
            );
          })}
        </Card>
        </>
      )}

      <Card>
        <Text style={[s.cardTitle, { fontSize: 17 * scale }]}>تصدير النتائج</Text>
        <PrimaryButton
          label="مشاركة التقرير العربي"
          onPress={() => void shareArabic()}
          accessibilityLabel="مشاركة تقرير مراجعة الصوت بالعربية"
        />
        <PrimaryButton
          label="مشاركة قائمة الإصلاح (JSON)"
          onPress={() => void shareJson()}
          color={colors.sky}
          accessibilityLabel="مشاركة قائمة المقاطع المرفوضة والمحتاجة تعديلًا بصيغة JSON"
        />
        <Pressable
          accessibilityLabel={showJson ? 'إخفاء نص JSON' : 'إظهار نص JSON للنسخ'}
          accessibilityRole="button"
          style={s.smallBtn}
          onPress={() => setShowJson((v) => !v)}
        >
          <Text style={[s.smallBtnText, { fontSize: 15 * scale }]}>{showJson ? 'إخفاء JSON' : 'إظهار JSON للنسخ'}</Text>
        </Pressable>
        {showJson ? (
          <TextInput
            accessibilityLabel="نص JSON لقائمة الإصلاح، قابل للنسخ"
            style={[s.jsonBox, { fontSize: 12 * scale }]}
            value={exportRejectedJson(GROUPS, reviews)}
            multiline
            editable={false}
          />
        ) : null}
      </Card>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing.md, gap: spacing.md },
  body: { color: colors.text, textAlign: 'right', writingDirection: 'rtl', lineHeight: 24 },
  muted: { color: colors.muted, textAlign: 'right', writingDirection: 'rtl' },
  label: { color: colors.text, fontWeight: '700', textAlign: 'right', writingDirection: 'rtl' },
  cardTitle: { fontWeight: '800', color: colors.text, textAlign: 'right', writingDirection: 'rtl' },
  expected: {
    color: colors.muted,
    fontWeight: '700',
    textAlign: 'center',
    writingDirection: 'rtl',
  },
  pronRow: { alignItems: 'center', paddingVertical: spacing.sm },
  pronText: { alignItems: 'center', gap: spacing.xs },
  diacritized: {
    color: colors.text,
    fontWeight: '900',
    textAlign: 'center',
    writingDirection: 'rtl',
  },
  badge: {
    color: colors.orange,
    fontWeight: '800',
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  warn: { color: colors.danger, textAlign: 'right', writingDirection: 'rtl' },
  input: {
    minHeight: MIN_TOUCH,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.button,
    paddingHorizontal: spacing.md,
    textAlign: 'right',
    writingDirection: 'rtl',
    color: colors.text,
    backgroundColor: colors.card,
  },
  jsonBox: {
    minHeight: 160,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.button,
    padding: spacing.sm,
    color: colors.text,
    backgroundColor: colors.surfaceAlt,
    textAlign: 'left',
  },
  barTrack: {
    height: 12,
    borderRadius: radii.chip,
    backgroundColor: colors.border,
    overflow: 'hidden',
  },
  barFill: { height: '100%', backgroundColor: colors.green },
  row: { flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' },
  gap: { gap: spacing.sm },
  verdictBtn: {
    minHeight: MIN_TOUCH,
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: radii.button,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  verdictText: { color: '#fff', fontWeight: '800' },
  smallBtn: {
    minHeight: MIN_TOUCH,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: radii.button,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
    paddingHorizontal: spacing.md,
    flexGrow: 1,
  },
  smallBtnText: { color: colors.text, fontWeight: '700' },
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
  groupRow: {
    minHeight: MIN_TOUCH,
    gap: spacing.xs,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
});
