import { useEffect, useMemo, useState } from 'react';
import { View, Text, TextInput, StyleSheet, ScrollView, Share, Platform, Modal, Pressable } from 'react-native';

function PressableLabel({ day, onPress, scale }: { day: WeeklyPlanDay; onPress: () => void; scale: number }) {
  return (
    <Pressable accessibilityLabel={`${day.dayAr}: ${skillTitle(day.skillId)}، ${day.minutes} دقائق`} accessibilityHint="اضغط لتبديل مهارة هذا اليوم" accessibilityRole="button" style={{ minHeight: MIN_TOUCH, justifyContent: 'center' }} onPress={onPress}>
      <Text style={{ fontSize: 15 * scale, color: colors.text }}>{day.dayAr}: <Text style={{ fontWeight: '800' }}>{day.skillId ? skillTitle(day.skillId) : 'جلسة حرة'}</Text> — {day.minutes} دقائق ({day.reasonAr})</Text>
    </Pressable>
  );
}
import { router } from 'expo-router';
import { colors, radii, spacing, MIN_TOUCH } from '../src/theme/colors';
import { ScreenHeader, PrimaryButton, Card, SkillStateBadge, ChoiceButton } from '../src/components/ui';
import { useTextScale } from '../src/components/hooks';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  getProfile, getRewards, getAllMastery, getMasteredSkills, getWeakSkills, getTotalMinutes,
  hasParentPin, setParentPin, checkParentPinGuarded, resetAllProgress, getMasteryState, levelForXp,
  diagnoseSkill, exportBackup, importBackup, getPlacement, MATH_ERROR_LABELS_AR,
  domainSummary, skillConfidence, plainErrorExplanation, weeklyPlan, applyPlanEdit,
  getWeeklyPlan, saveWeeklyPlan, getAttemptLog, attemptLogByDay,
  getFluencyRecords, getDueDelayedTests, getDueReviews,
  isParentPreview, setParentPreview,
  type Profile, type RewardsState, type SkillEvidence, type WeeklyPlanDay, type FluencyRecord, type DelayedReadingRecord,
} from '../src/components/engineAdapter';
import { getSkills, skillTitle, skillRoute, prerequisiteFor, mergedEvidence } from '../src/components/contentAdapter';
import { getReviewSummary } from '../src/audio/reviewStatus';
import { buildParentSummary, buildShareableReport, stripChildName } from '../src/engine/parentSummary';
import ParentTools from '../src/components/ParentTools';
import ParentPinGate from '../src/components/ParentPinGate';
import { useParentSession } from '../src/components/ParentSession';
import { isWipeConfirmText, sanitizePinInput, validatePinSetup } from '../src/engine/parentSession';
import { encryptBackupText, decryptBackupText, isEncryptedBackupText, backupEncryptionAvailable } from '../src/engine/backup';

function pct(n: number, d: number): string { return d ? `${Math.round((n / d) * 100)}%` : '—'; }
function fmtDate(iso: string | null): string { return iso ? iso.slice(0, 10) : '—'; }
function trend(ev: SkillEvidence): 'improved' | 'steady' | 'needs-work' | 'new' {
  if (ev.history.length < 4) return 'new';
  const half = Math.floor(ev.history.length / 2);
  const acc = (arr: typeof ev.history) => { const a = arr.reduce((s, h) => s + h.attempts, 0); const c = arr.reduce((s, h) => s + h.correct, 0); return a ? c / a : 0; };
  const diff = acc(ev.history.slice(half)) - acc(ev.history.slice(0, half));
  return diff >= 0.15 ? 'improved' : diff <= -0.15 ? 'needs-work' : 'steady';
}
const TREND_LABELS = { improved: '📈 تحسّن', steady: '➡️ ثابت', 'needs-work': '📉 يحتاج عملًا', new: '🌱 بيانات قليلة بعد' } as const;

export default function Parent() {
  return (
    <ParentPinGate title="🔐 لوحة ولي الأمر">
      <ParentDashboard />
    </ParentPinGate>
  );
}

// M-I (Round 7): parent-visible audio-cache management. The SW cache API
// existed without UI; this card shows cached clip count/size and lets the
// parent delete one lesson's clips or clear everything. speak.ts loads
// dynamically so the parent route does not hoist the clip map.
function DownloadsCard({ scale, onMsg }: { scale: number; onMsg: (m: string) => void }) {
  const [stats, setStats] = useState<{ entries: number; bytes: number } | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [lessons, setLessons] = useState<{ id: string; titleAr: string; keys: string[] }[]>([]);
  const [busy, setBusy] = useState(false);
  async function refresh() {
    const speak = await import('../src/audio/speak');
    setStats(await speak.getAudioCacheStats());
    setLoaded(true);
  }
  useEffect(() => {
    refresh().catch(() => setLoaded(true));
    (async () => {
      const rec = await import('../src/components/recovery/lessons');
      const list = rec.getRecoveryLessonMetas().map((l) => ({ id: l.id, titleAr: l.titleAr, keys: l.audioKeys }))
        .filter((l) => l.keys.length > 0);
      setLessons(list);
    })().catch(() => undefined);
  }, []);
  const mb = stats ? (stats.bytes / 1048576).toFixed(2) : '0';
  return (
    <Card>
      <Text style={{ fontSize: 18 * scale, fontWeight: '800', color: colors.text }}>⬇️ التنزيلات والصوتيات المحفوظة</Text>
      {Platform.OS !== 'web' ? <Text style={{ fontSize: 14 * scale, color: colors.muted }}>إدارة ذاكرة الصوتيات متاحة في نسخة الويب.</Text>
        : !loaded ? <Text style={{ fontSize: 14 * scale, color: colors.muted }}>جارٍ قياس الذاكرة…</Text>
        : stats === null ? <Text style={{ fontSize: 14 * scale, color: colors.muted }}>ذاكرة الصوتيات غير نشطة بعد — ستظهر بعد أول تشغيل صوتي.</Text>
        : <Text style={{ fontSize: 15 * scale, color: colors.text }}>المقاطع المحفوظة على الجهاز: {stats.entries} مقطعًا — الحجم: {mb} ميغابايت</Text>}
      {lessons.map((l) => (
        <PrimaryButton key={l.id} label={`حذف صوتيات درس: ${l.titleAr} (${l.keys.length})`} color={colors.orange} onPress={async () => {
          if (busy) return; setBusy(true);
          const speak = await import('../src/audio/speak');
          const n = await speak.deleteCachedClips(l.keys);
          await refresh(); setBusy(false);
          onMsg(n ? `حُذفت ${n} مقاطع من درس «${l.titleAr}»` : `لا مقاطع محفوظة لدرس «${l.titleAr}»`);
        }} />
      ))}
      <PrimaryButton label="مسح كل الصوتيات المحفوظة" color={colors.danger} onPress={async () => {
        if (busy) return; setBusy(true);
        const speak = await import('../src/audio/speak');
        const ok = await speak.clearAudioCache();
        await refresh(); setBusy(false);
        onMsg(ok ? 'مُسحت كل الصوتيات المحفوظة — ستُنزَّل من جديد عند الحاجة' : 'تعذّر المسح — الذاكرة غير نشطة');
      }} />
    </Card>
  );
}

function ParentDashboard() {
  const session = useParentSession();
  const scale = useTextScale();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [r, setR] = useState<RewardsState>({ xp: 0, coins: 0, stars: 0 });
  const [mastered, setMastered] = useState<string[]>([]);
  const [weak, setWeak] = useState<string[]>([]);
  const [minutes, setMinutes] = useState(0);
  const [all, setAll] = useState<Record<string, SkillEvidence>>({});
  const [placements, setPlacements] = useState<Record<string, string | null>>({});
  const [msg, setMsg] = useState('');
  const [newPin, setNewPin] = useState('');
  const [currentPin, setCurrentPin] = useState('');
  const [confirmNewPin, setConfirmNewPin] = useState('');
  const [resetConfirmText, setResetConfirmText] = useState('');
  const [backupText, setBackupText] = useState('');
  const [showBackup, setShowBackup] = useState(false);
  const [importText, setImportText] = useState('');
  const [plan, setPlan] = useState<WeeklyPlanDay[]>([]);
  const [planDay, setPlanDay] = useState<number | null>(null);
  const [byDay, setByDay] = useState<{ day: string; attempts: number; correct: number }[]>([]);
  const [fluency, setFluency] = useState<FluencyRecord[]>([]);
  const [delayedDue, setDelayedDue] = useState<DelayedReadingRecord[]>([]);
  const [preview, setPreview] = useState(false);
  const [audioReview, setAudioReview] = useState<string>('');
  const [includeNameInReport, setIncludeNameInReport] = useState(false);
  useEffect(() => { (async () => { setPreview(await isParentPreview()); await load(); })(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  async function load() {
    setProfile(await getProfile()); setR(await getRewards());
    setMastered(await getMasteredSkills());
    const weakNow = await getWeakSkills(); setWeak(weakNow);
    setMinutes(await getTotalMinutes());
    const allNow = await getAllMastery(); setAll(allNow);
    setPlacements({ arabic: await getPlacement('arabic'), math: await getPlacement('math'), english: await getPlacement('english') });
    const savedPlan = await getWeeklyPlan();
    const dueNow = await getDueReviews();
    const nextSkills = getSkills().filter((sk) => !weakNow.includes(sk.id)).slice(0, 4).map((sk) => sk.id);
    setPlan(savedPlan ?? weeklyPlan(weakNow, dueNow, nextSkills));
    setByDay(attemptLogByDay(await getAttemptLog(), 14));
    setFluency(await getFluencyRecords());
    setDelayedDue(await getDueDelayedTests());
    try {
      await (await import('../src/audio/studioOverlay')).refreshStudioOverlay();
      const summary = getReviewSummary();
      setAudioReview(`معتمدة ${summary.byStatus.approved} من ${summary.total} مقطعًا (${summary.approvedPercent}%)${summary.locallyApproved ? ` — منها ${summary.locallyApproved} معتمدة محليًا في الاستوديو على هذا الجهاز` : ''} — بانتظار المراجعة ${summary.byStatus.pending}، تحتاج إصلاحًا ${summary.byStatus['needs-fix']}`);
    } catch { setAudioReview(''); }
  }
  async function editPlanDay(dayIndex: number, skillId: string) {
    const next = applyPlanEdit(plan, dayIndex, skillId);
    setPlan(next);
    await saveWeeklyPlan(next);
    setPlanDay(null);
    setMsg('✅ حُفظت خطة الأسبوع');
  }
  const skills = useMemo(() => getSkills().filter((sk) => all[sk.id] || (sk.legacyIds ?? []).some((id) => all[id])), [all]);
  const domains = useMemo(() => domainSummary(getSkills().map((sk) => ({ skillId: sk.id, domain: sk.domain, evidence: mergedEvidence(all, sk) }))), [all]);
  const fluencyByLevel = useMemo(() => {
    const reading = fluency.filter((f) => f.mode !== 'listening' && f.result.valid);
    const keys = new Map<string, FluencyRecord[]>();
    for (const f of reading) {
      const k = `${f.language}:${f.level}`;
      keys.set(k, [...(keys.get(k) ?? []), f]);
    }
    return [...keys.entries()].map(([k, list]) => {
      const sorted = [...list].sort((a, b) => a.at.localeCompare(b.at));
      return { key: k, latest: sorted[sorted.length - 1], count: sorted.length };
    });
  }, [fluency]);
  const diagnoses = useMemo(() => weak.slice(0, 4).map((id) => ({
    id,
    items: diagnoseSkill(id, all[id]).map((d) => ({
      ...d,
      recommendation: { ...d.recommendation, lessonRoute: skillRoute(id), prerequisiteSkillId: d.recommendation.prerequisiteSkillId ?? (prerequisiteFor(id) || null) },
    })),
  })), [weak, all]);

  const plainSummary = useMemo(() => buildParentSummary(getSkills().map((sk) => {
    const ev = mergedEvidence(all, sk);
    const topError = Object.entries(ev.errorCounts).sort((a, b) => b[1] - a[1])[0];
    return {
      skillId: sk.id, titleAr: sk.titleAr, domain: sk.domain,
      attempts: ev.attempts, correct: ev.correct,
      independentAttempts: ev.independentAttempts, independentCorrect: ev.independentCorrect,
      hintsUsed: ev.hintsUsed, sessions: ev.sessions, history: ev.history,
      state: getMasteryState(ev), topErrorAr: topError ? (MATH_ERROR_LABELS_AR[topError[0]] ?? topError[0]) : undefined,
    };
  })), [all]);

  const report = useMemo(() => {
    const domainLevel = (domain: string) => {
      const placed = placements[domain];
      return placed ? skillTitle(placed) : 'لم يُجرَ اختبار المستوى بعد';
    };
    const recs = diagnoses.slice(0, 3).map((d, i) => `${i + 1}. ${skillTitle(d.id)}: ${d.items[0]?.recommendation.causeAr ?? ''} — تدريب ${d.items[0]?.recommendation.durationMin ?? 10} دقائق. نشاط منزلي: ${d.items[0]?.recommendation.homeActivityAr ?? ''}`).join('\n');
    const detailed = `تقرير ${profile?.name ?? 'الطفل'} — أكاديمية الأبطال
المستوى العام: ${levelForXp(r.xp)} | XP: ${r.xp} | وقت التعلم: ${minutes} دقيقة
مستوى القراءة العربية: يبدأ من «${domainLevel('arabic')}»
مستوى الحساب: يبدأ من «${domainLevel('math')}»
مستوى الإنجليزية: يبدأ من «${domainLevel('english')}»
مهارات متقنة: ${mastered.map(skillTitle).join('، ') || 'لا شيء بعد — كل بطل يبدأ من خطوة'}
مهارات تحتاج عملًا: ${weak.map(skillTitle).join('، ') || 'لا شيء'}
توصيات الأسبوع القادم:
${recs || 'الاستمرار على جلسة قصيرة يوميًا مع المراجعة الذكية.'}`;
    const plain = buildShareableReport(plainSummary, { childName: profile?.name, includeName: includeNameInReport });
    const safeDetailed = includeNameInReport ? detailed : stripChildName(detailed, profile?.name);
    return `${plain}\n\n--- تفاصيل ---\n${safeDetailed}`;
  }, [profile, r, minutes, placements, mastered, weak, diagnoses, plainSummary, includeNameInReport]);

  async function shareReport() {
    if (Platform.OS === 'web') {
      try { await (globalThis as { navigator?: { clipboard?: { writeText: (t: string) => Promise<void> } } }).navigator?.clipboard?.writeText(report); setMsg('تم نسخ التقرير — الصقه أينما تريد'); return; } catch { /* fallthrough */ }
    }
    await Share.share({ message: report });
  }
  async function doExport() {
    let json = await exportBackup();
    let encrypted = false;
    if (backupPass.trim()) {
      const enc = await encryptBackupText(json, backupPass.trim());
      if (enc) { json = enc; encrypted = true; }
      else { setMsg('التشفير غير متاح على هذا المتصفح — صُدّرت النسخة دون تشفير'); }
    }
    setBackupEncrypted(encrypted);
    setBackupText(json); setShowBackup(true);
    if (Platform.OS === 'web') {
      try {
        const doc = (globalThis as { document?: { createElement: (t: string) => { href: string; download: string; click: () => void } } }).document;
        if (!doc) throw new Error('no document');
        const blob = new Blob([json], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = doc.createElement('a'); a.href = url; a.download = 'heroes-academy-backup.json'; a.click();
        URL.revokeObjectURL(url);
      } catch { /* النسخ اليدوي متاح في النافذة */ }
    }
  }
  const [importPreview, setImportPreview] = useState<string>('');
  const [backupPass, setBackupPass] = useState('');
  const [importPass, setImportPass] = useState('');
  const [backupEncrypted, setBackupEncrypted] = useState(false);
  function previewImport() {
    try {
      const parsed = JSON.parse(importText) as { app?: string; version?: number; exportedAt?: string; data?: { mastery?: Record<string, unknown>; attemptLog?: unknown[] } };
      if (!parsed || typeof parsed !== 'object' || !parsed.data) { setImportPreview(''); setMsg('النص الملصق ليس نسخة احتياطية صالحة'); return; }
      const skills = parsed.data.mastery ? Object.keys(parsed.data.mastery).length : 0;
      const attempts = Array.isArray(parsed.data.attemptLog) ? parsed.data.attemptLog.length : 0;
      setImportPreview(`معاينة النسخة: إصدار ${parsed.version ?? '؟'} — مهارات: ${skills} — محاولات مسجلة: ${attempts}. الاستعادة استبدال كامل: ستُحذف أي بيانات حالية غير موجودة في هذه النسخة (كتابات وتقدم وقياسات)، وستُصدَّر نسختك الحالية أولًا احتياطًا.`);
      setMsg('');
    } catch { setImportPreview(''); setMsg('النص الملصق ليس نسخة احتياطية صالحة'); }
  }
  async function doImport() {
    if (isEncryptedBackupText(importText)) {
      if (!importPass.trim()) { setMsg('هذه النسخة مشفّرة — أدخل كلمة سر فك التشفير أولًا'); return; }
      const plain = await decryptBackupText(importText, importPass.trim());
      if (!plain) { setMsg('تعذّر فك التشفير — تحقق من كلمة السر'); return; }
      setImportText(plain);
      setMsg('تم فك التشفير — راجع المعاينة ثم أكّد الاستعادة');
      return;
    }
    if (!importPreview) { previewImport(); return; }
    // Safety: export the current progress before replacing it.
    const current = await exportBackup();
    setBackupText(current); setShowBackup(true);
    const res = await importBackup(importText);
    if (res.ok) { setMsg(`✅ تمت استعادة النسخة الاحتياطية باستبدال كامل${res.clearedCount ? ` — حُذفت ${res.clearedCount} بيانات قديمة غير موجودة في النسخة` : ''} — نسختك السابقة معروضة في النافذة احتياطًا`); setImportPreview(''); await load(); }
    else setMsg(`تعذّرت الاستعادة: ${res.error ?? 'خطأ غير معروف'}`);
  }


  return (
    <ScrollView contentContainerStyle={s.wrap}>
      <ScreenHeader title="👨‍👩‍👧 لوحة ولي الأمر" instructionAr="أدلة تعلّم طفلك وخطوته التالية" />
      <PrimaryButton label="🔒 قفل اللوحة" color={colors.orange} onPress={() => session.lock()} accessibilityHint="يقفل لوحة ولي الأمر فورًا" />
      <Card>
        <Text style={{ fontSize: 16 * scale, color: colors.text }}>الطفل: {profile?.avatar} {profile?.name ?? 'بطل'} — الصف {profile?.grade ?? 'الرابع'}</Text>
        <Text style={{ fontSize: 16 * scale, color: colors.text }}>المستوى: {levelForXp(r.xp)} | XP: {r.xp} | ⭐ {r.stars} | 🪙 {r.coins}</Text>
        <Text style={{ fontSize: 16 * scale, color: colors.text }}>وقت التعلم الكلي: {minutes} دقيقة</Text>
        <Text style={{ fontSize: 14 * scale, color: colors.muted }}>بيانات طفلك (الاسم والتقدم والكتابات) تبقى على هذا الجهاز فقط ولا تُرسل لأي جهة. عند فتح التطبيق عبر الإنترنت يرى خادم الاستضافة طلبات ملفات التطبيق نفسها فقط، دون أي بيانات عن طفلك.</Text>
        <PrimaryButton label={preview ? 'إيقاف وضع المعاينة' : '👀 معاينة تجربة الطفل'} color={preview ? colors.orange : colors.violet} onPress={async () => { const next = !preview; await setParentPreview(next); setPreview(next); setMsg(next ? 'وضع المعاينة يعمل: لن يُحفظ أي تقدم' : 'توقف وضع المعاينة'); }} accessibilityHint="تجربة التطبيق كطفل دون حفظ أي تقدم" />
      </Card>

      <Card>
        <Text style={{ fontSize: 18 * scale, fontWeight: '800', color: colors.text }}>📝 ملخص الأسبوع بلغة بسيطة</Text>
        {plainSummary.linesAr.map((line, i) => (
          <Text key={i} style={{ fontSize: 15 * scale, color: colors.text, lineHeight: 23 * scale }}>{line}</Text>
        ))}
        <Text style={{ fontSize: 13 * scale, color: colors.muted }}>هذا الملخص يقارن طفلك بنفسه فقط، ولا يدّعي إتقانًا إلا بدليل مستقل كافٍ.</Text>
      </Card>

      <Card>
        <ParentTools />
      </Card>

      <Text style={{ fontSize: 19 * scale, fontWeight: '800', color: colors.text }}>🧭 ملخص المجالات</Text>
      {domains.map((d) => (
        <Card key={d.domain}>
          <Text style={{ fontSize: 17 * scale, fontWeight: '800', color: colors.text }}>{d.domain === 'arabic' ? '🔤 العربية' : d.domain === 'math' ? '🔢 الرياضيات' : '🌍 الإنجليزية'}</Text>
          <Text style={{ fontSize: 14 * scale, color: colors.text }}>متقنة: {d.mastered} | قيد التعلم: {d.learning} | تحتاج مراجعة: {d.needsReview} | بيانات قليلة: {d.insufficient}</Text>
        </Card>
      ))}

      <Card>
        <Text style={{ fontSize: 18 * scale, fontWeight: '800', color: colors.text }}>🗓️ خطة الأسبوع</Text>
        <Text style={{ fontSize: 13 * scale, color: colors.muted }}>اضغط يومًا لتبديل مهارته من قائمة الاحتياجات، ثم يُحفظ التعديل.</Text>
        {plan.map((d, i) => (
          <View key={d.dayAr} style={{ gap: 4 }}>
            <PressableLabel day={d} onPress={() => setPlanDay(planDay === i ? null : i)} scale={scale} />
            {planDay === i && (
              <View style={s.rowWrap}>
                {[...weak, ...getSkills().slice(0, 6).map((sk) => sk.id)].filter((v, idx, arr) => arr.indexOf(v) === idx).slice(0, 8).map((sid) => (
                  <ChoiceButton key={sid} label={skillTitle(sid)} state={d.skillId === sid ? 'selected' : 'idle'} onPress={() => editPlanDay(i, sid)} />
                ))}
              </View>
            )}
          </View>
        ))}
        <PrimaryButton label="إعادة توليد الخطة" color={colors.sky} onPress={async () => { const dueNow = await getDueReviews(); const next = weeklyPlan(weak, dueNow, getSkills().slice(0, 4).map((sk) => sk.id)); setPlan(next); await saveWeeklyPlan(next); }} />
      </Card>

      <Card>
        <Text style={{ fontSize: 18 * scale, fontWeight: '800', color: colors.text }}>📈 التقدم آخر 14 يومًا</Text>
        <View style={s.bars} accessibilityLabel="رسم محاولات آخر أربعة عشر يومًا">
          {byDay.map((d) => {
            const maxAtt = Math.max(1, ...byDay.map((x) => x.attempts));
            return (
              <View key={d.day} style={s.barCol}>
                <View style={[s.bar, { height: 6 + (d.attempts / maxAtt) * 34, backgroundColor: d.attempts && d.correct / d.attempts >= 0.7 ? colors.success : colors.gentleWrong }]} />
                <Text style={{ fontSize: 9 * scale, color: colors.muted }}>{d.day.slice(8)}</Text>
              </View>
            );
          })}
        </View>
        <Text style={{ fontSize: 13 * scale, color: colors.muted }}>محاولات هذا الأسبوع: {byDay.slice(-7).reduce((n, d) => n + d.attempts, 0)} — الأسبوع الماضي: {byDay.slice(0, 7).reduce((n, d) => n + d.attempts, 0)}</Text>
      </Card>

      <Card>
        <Text style={{ fontSize: 18 * scale, fontWeight: '800', color: colors.text }}>📖 طلاقة القراءة (بملاحظة ولي الأمر)</Text>
        {fluencyByLevel.length === 0 && <Text style={{ fontSize: 14 * scale, color: colors.muted }}>لا قياسات بعد — ابدأ من «طلاقة القراءة» في عالم العربية أو نصوص الإنجليزية.</Text>}
        {fluencyByLevel.map(({ key, latest, count }) => (
          <Text key={key} style={{ fontSize: 14 * scale, color: colors.text }}>
            {latest.language === 'arabic' ? 'عربية' : 'إنجليزية'} — مستوى {latest.level}: سرعة {Math.round(latest.result.wcpm)} كلمة/دقيقة، دقة {Math.round(latest.result.accuracy * 100)}%، فهم {Math.round(latest.result.comprehension * 100)}% ({count} قياس)
          </Text>
        ))}
        {delayedDue.length > 0 && <Text style={{ fontSize: 14 * scale, color: colors.orange }}>📅 إعادة قياس مستحقة: {delayedDue.map((d) => `${skillTitle(d.skillId.replace('deep:', ''))} (${d.stage} أيام)`).join('، ')}</Text>}
        <PrimaryButton label="قياس طلاقة عربية" color={colors.sky} onPress={() => router.push('/arabic/fluency' as never)} />
        <PrimaryButton label="قياس طلاقة إنجليزية" color={colors.violet} onPress={() => router.push('/english/reading' as never)} />
      </Card>

      <Card>
        <Text style={{ fontSize: 18 * scale, fontWeight: '800', color: colors.text }}>🎧 مراجعة الصوت</Text>
        <Text style={{ fontSize: 14 * scale, color: colors.muted }}>{audioReview ? `حالة مراجعة المقاطع الصوتية: ${audioReview}` : 'لا توجد بيانات مراجعة صوت بعد على هذا الجهاز.'}</Text>
      </Card>

      <Text style={{ fontSize: 19 * scale, fontWeight: '800', color: colors.text }}>📊 أدلة المهارات</Text>
      {skills.length === 0 && <Text style={{ fontSize: 15 * scale, color: colors.muted }}>لا توجد أدلة بعد — شجّع طفلك على بدء أول درس.</Text>}
      {skills.map((sk) => {
        const ev = mergedEvidence(all, sk);
        if (ev.attempts === 0) return null;
        const state = getMasteryState(ev);
        const conf = skillConfidence(ev);
        const topErrors = Object.entries(ev.errorCounts).sort((a, b) => b[1] - a[1]).slice(0, 2);
        const last14 = ev.history.slice(-14);
        const maxAtt = Math.max(1, ...last14.map((h) => h.attempts));
        const remedialId = prerequisiteFor(sk.id);
        return (
          <Card key={sk.id}>
            <View style={s.rowBetween}>
              <Text style={{ fontSize: 17 * scale, fontWeight: '800', color: colors.text }}>{sk.titleAr}</Text>
              <SkillStateBadge state={state} />
            </View>
            <Text style={{ fontSize: 13 * scale, fontWeight: '700', color: conf.level === 'insufficient' ? colors.orange : colors.success }}>ثقة القياس: {conf.labelAr} — محاولات مستقلة: {ev.independentAttempts}</Text>
            {conf.showPercent ? (
              <Text style={{ fontSize: 14 * scale, color: colors.text }}>
                المحاولات: {ev.attempts} | الدقة: {pct(ev.correct, ev.attempts)} ({ev.correct}/{ev.attempts}) | الدقة المستقلة: {pct(ev.independentCorrect, ev.independentAttempts)} ({ev.independentCorrect}/{ev.independentAttempts})
              </Text>
            ) : (
              <Text style={{ fontSize: 14 * scale, color: colors.text }}>المحاولات: {ev.attempts} (مستقلة: {ev.independentAttempts}) — بيانات قليلة بعد، لا نعرض نسبة حتى تكتمل الأدلة</Text>
            )}
            <Text style={{ fontSize: 14 * scale, color: colors.text }}>
              التلميحات: {ev.hintsUsed} (أقصى مستوى {ev.maxHintLevel}) | آخر تدريب: {fmtDate(ev.lastTrainedAt)}
            </Text>
            <Text style={{ fontSize: 14 * scale, color: colors.text }}>
              آخر اختبار مستقل: {ev.lastIndependentTest ? `${ev.lastIndependentTest.score}/${ev.lastIndependentTest.total} في ${fmtDate(ev.lastIndependentTest.at)}` : 'لم يُجرَ بعد'}
            </Text>
            <Text style={{ fontSize: 14 * scale, color: colors.text }}>
              الاحتفاظ: مرحلة {ev.retention.stage} | المراجعة القادمة: {fmtDate(ev.retention.nextDueAt)} | آخر نجاح: {fmtDate(ev.retention.lastPassedAt)}
            </Text>
            {topErrors.map(([t, n]) => (
              <View key={t} style={{ gap: 2 }}>
                <Text style={{ fontSize: 14 * scale, color: colors.text }}>خطأ متكرر: {MATH_ERROR_LABELS_AR[t] ?? t} ({n} مرة)</Text>
                <Text style={{ fontSize: 13 * scale, color: colors.muted }}>{plainErrorExplanation(t)}</Text>
              </View>
            ))}
            {remedialId && state !== 'stable-mastered' && (
              <Text style={{ fontSize: 13 * scale, color: colors.muted }}>درس علاجي مقترح: «{skillTitle(remedialId)}» — لأنه الأساس الذي تُبنى عليه هذه المهارة.</Text>
            )}
            <Text style={{ fontSize: 14 * scale, fontWeight: '700', color: colors.violet }}>التطور: {TREND_LABELS[trend(ev)]}</Text>
            {last14.length > 0 && (
              <View style={s.bars} accessibilityLabel={`رسم تقدم آخر ${last14.length} يوم`}>
                {last14.map((h) => (
                  <View key={h.day} style={s.barCol}>
                    <View style={[s.bar, { height: 6 + (h.attempts / maxAtt) * 34, backgroundColor: h.attempts && h.correct / h.attempts >= 0.7 ? colors.success : colors.gentleWrong }]} />
                    <Text style={{ fontSize: 9 * scale, color: colors.muted }}>{h.day.slice(8)}</Text>
                  </View>
                ))}
              </View>
            )}
          </Card>
        );
      })}

      <Text style={{ fontSize: 19 * scale, fontWeight: '800', color: colors.text }}>🩺 التشخيص والتوصيات</Text>
      {diagnoses.length === 0 && <Text style={{ fontSize: 15 * scale, color: colors.muted }}>لا مهارات تحتاج عملًا خاصًا الآن. استمر على المراجعة اليومية القصيرة.</Text>}
      {diagnoses.map(({ id, items }) => (
        <Card key={id}>
          <Text style={{ fontSize: 17 * scale, fontWeight: '800', color: colors.text }}>{skillTitle(id)}</Text>
          {items.map((d) => (
            <View key={d.code} style={{ gap: 4 }}>
              <Text style={{ fontSize: 15 * scale, color: colors.text }}>{d.messageAr}</Text>
              <Text style={{ fontSize: 14 * scale, color: colors.muted }}>السبب: {d.recommendation.causeAr}</Text>
              <Text style={{ fontSize: 14 * scale, color: colors.muted }}>مدة مقترحة: {d.recommendation.durationMin} دقائق{d.recommendation.prerequisiteSkillId ? ` | مهارة سابقة: ${skillTitle(d.recommendation.prerequisiteSkillId)}` : ''}</Text>
              <Text style={{ fontSize: 14 * scale, color: colors.muted }}>نشاط منزلي دون شاشة: {d.recommendation.homeActivityAr}</Text>
              <PrimaryButton label="افتح الدرس المناسب" onPress={() => router.push(d.recommendation.lessonRoute as never)} />
            </View>
          ))}
        </Card>
      ))}

      <Card>
        <Text style={{ fontSize: 18 * scale, fontWeight: '800', color: colors.text }}>📄 التقرير القابل للمشاركة</Text>
        <Text style={{ fontSize: 14 * scale, color: colors.text, lineHeight: 22 * scale }}>{report}</Text>
        <Pressable focusable accessibilityLabel="إظهار اسم الطفل في التقرير المشترك" accessibilityRole="switch" accessibilityState={{ checked: includeNameInReport }} accessibilityHint="عند الإيقاف يظهر اسم مستعار بدل اسم الطفل" style={{ minHeight: MIN_TOUCH, justifyContent: 'center' }} onPress={() => setIncludeNameInReport(!includeNameInReport)}>
          <Text style={{ fontSize: 15 * scale, fontWeight: '700', color: colors.text }}>{includeNameInReport ? '✅' : '⬜'} إظهار اسم الطفل في التقرير (الافتراضي: اسم مستعار «بطلنا»)</Text>
        </Pressable>
        <PrimaryButton label="مشاركة / نسخ التقرير" onPress={shareReport} />
        {Platform.OS === 'web' ? <PrimaryButton label="⬇️ تنزيل التقرير كملف نصي" color={colors.sky} onPress={() => {
          try {
            const doc = (globalThis as { document?: { createElement: (t: string) => { href: string; download: string; click: () => void } } }).document;
            if (!doc) throw new Error('no document');
            const blob = new Blob([report], { type: 'text/plain;charset=utf-8' });
            const url = URL.createObjectURL(blob);
            const a = doc.createElement('a'); a.href = url; a.download = 'heroes-academy-report.txt'; a.click();
            URL.revokeObjectURL(url);
            setMsg('تم تنزيل التقرير');
          } catch { setMsg('تعذّر التنزيل — استخدم النسخ بدلًا منه'); }
        }} /> : null}
      </Card>

      <DownloadsCard scale={scale} onMsg={setMsg} />

      <Card>
        <Text style={{ fontSize: 18 * scale, fontWeight: '800', color: colors.text }}>💾 النسخ الاحتياطي المحلي</Text>
        <Text style={{ fontSize: 13 * scale, color: colors.orange, lineHeight: 20 * scale }}>تنبيه: النسخة الاحتياطية تحتوي اسم الطفل وكتاباته وأوقات محاولاته. لا تشاركها إلا مع من تثق به، أو شفّرها بكلمة سر قبل المشاركة.</Text>
        <TextInput accessibilityLabel="كلمة سر تشفير النسخة الاحتياطية اختيارية" style={[s.input, { fontSize: 15 * scale }]} secureTextEntry value={backupPass} onChangeText={setBackupPass} placeholder={backupEncryptionAvailable() ? 'كلمة سر للتشفير (اختياري — اتركها فارغة لنسخة عادية)' : 'التشفير غير متاح على هذا المتصفح'} />
        <PrimaryButton label={backupPass.trim() ? 'تصدير نسخة مشفّرة 🔐' : 'تصدير نسخة احتياطية'} color={colors.sky} onPress={doExport} />
        <TextInput accessibilityLabel="الصق النسخة الاحتياطية هنا للاستعادة" style={[s.input, { fontSize: 13 * scale, minHeight: 80 }]} multiline value={importText} onChangeText={(t) => { setImportText(t); setImportPreview(''); }} placeholder="الصق نص النسخة الاحتياطية هنا للاستعادة" />
        {isEncryptedBackupText(importText) ? <TextInput accessibilityLabel="كلمة سر فك تشفير النسخة" style={[s.input, { fontSize: 15 * scale }]} secureTextEntry value={importPass} onChangeText={setImportPass} placeholder="كلمة سر فك التشفير" /> : null}
        {importPreview ? <Text style={{ fontSize: 14 * scale, color: colors.orange, lineHeight: 22 * scale }}>{importPreview}</Text> : null}
        <PrimaryButton label={importPreview ? 'تأكيد الاستعادة واستبدال التقدم الحالي' : 'معاينة النسخة قبل الاستعادة'} color={colors.orange} onPress={doImport} />
      </Card>

      <Card>
        <Text style={{ fontSize: 18 * scale, fontWeight: '800', color: colors.text }}>⚙️ الإدارة</Text>
        <PrimaryButton label="إعدادات التطبيق" color={colors.sky} onPress={() => router.push('/settings' as never)} />
        <Text style={{ fontSize: 15 * scale, fontWeight: '700', color: colors.text }}>تغيير الرقم السري (يتطلب الرقم الحالي)</Text>
        <TextInput accessibilityLabel="الرقم السري الحالي" style={[s.input, { fontSize: 18 * scale }]} keyboardType="numeric" secureTextEntry maxLength={4} value={currentPin} onChangeText={(t) => setCurrentPin(sanitizePinInput(t))} placeholder="الرقم الحالي" />
        <TextInput accessibilityLabel="رقم سري جديد" style={[s.input, { fontSize: 18 * scale }]} keyboardType="numeric" secureTextEntry maxLength={4} value={newPin} onChangeText={(t) => setNewPin(sanitizePinInput(t))} placeholder="رقم جديد (4 أرقام)" />
        <TextInput accessibilityLabel="تأكيد الرقم السري الجديد" style={[s.input, { fontSize: 18 * scale }]} keyboardType="numeric" secureTextEntry maxLength={4} value={confirmNewPin} onChangeText={(t) => setConfirmNewPin(sanitizePinInput(t))} placeholder="تأكيد الرقم الجديد" />
        <PrimaryButton label="تغيير الرقم السري" onPress={async () => {
          const check = await checkParentPinGuarded(currentPin);
          if (!check.ok) { setMsg(check.locked ? `محاولات كثيرة — حاول بعد ${check.retryAfterSec} ثانية` : 'الرقم الحالي غير صحيح'); return; }
          const err = validatePinSetup(newPin, confirmNewPin);
          if (err === 'format') { setMsg('الرقم الجديد يجب أن يكون 4 أرقام بالضبط'); return; }
          if (err === 'mismatch') { setMsg('الرقم الجديد وتأكيده غير متطابقين'); return; }
          const ok = await setParentPin(newPin);
          setCurrentPin(''); setNewPin(''); setConfirmNewPin('');
          setMsg(ok ? '✅ تم تغيير الرقم السري' : 'تعذّر تغيير الرقم');
        }} />
        <Text style={{ fontSize: 15 * scale, fontWeight: '700', color: colors.text }}>إعادة ضبط التقدم</Text>
        <Text style={{ fontSize: 13 * scale, color: colors.muted, lineHeight: 20 * scale }}>سيُحذف: التقدم والمهارات والمكافآت وقياسات الطلاقة وكتابات الطفل والخطط. سيبقى: الرقم السري وإعدادات الوصول وأحكام مراجعة الصوت. اكتب «مسح» للتأكيد.</Text>
        <TextInput accessibilityLabel="اكتب مسح لتأكيد إعادة الضبط" style={[s.input, { fontSize: 16 * scale }]} value={resetConfirmText} onChangeText={setResetConfirmText} placeholder="اكتب: مسح" />
        <PrimaryButton label="إعادة ضبط التقدم نهائيًا" color={colors.danger} onPress={async () => {
          if (!isWipeConfirmText(resetConfirmText)) { setMsg('اكتب كلمة «مسح» أولًا لتأكيد إعادة الضبط'); return; }
          await resetAllProgress({ keepProfile: true });
          setResetConfirmText('');
          await load();
          setMsg('تمت إعادة ضبط التقدم');
        }} />
      </Card>
      {msg ? <Text style={{ fontSize: 15 * scale, fontWeight: '700', color: colors.text, textAlign: 'center' }}>{msg}</Text> : null}

      <Card>
        <Text style={{ fontSize: 18 * scale, fontWeight: '800', color: colors.text }}>📜 مصادر الأصوات والنصوص ونسبتها</Text>
        <Text style={{ fontSize: 13 * scale, color: colors.muted, lineHeight: 20 * scale }}>
          أسماء الحروف (٢٦): تسجيل بشري من مستودع razunatmohammed88-cyber/arabic-alphabet-audio برخصة MIT ©2025.{'\n'}
          اسم حرف القاف: من «القاعدة النورانية» بصوت المفتي محمد غياث محيي الدين (Mufti Mohammed Ghiyas Mohiuddin)، المصدر Qamar Apps عبر مستودع tahaaljabre/qaida-noorania-audio، برخصة CC BY-SA 4.0 — يُشارك أي عمل مشتق منه بالرخصة نفسها.{'\n'}
          اسم حرف الطاء (ar_name_16): مقطع سابق لدمج المجموعة البشرية، ليس من مجموعة MIT ومصدره غير موثّق بعد — بانتظار فارس: سماعه واستبداله أو اعتماده، ولا يُقدَّم كصوت بشري معتمد. وكل مقاطع أسماء الحروف بانتظار اعتماد فارس بالسماع قبل أن تُعدّ أصواتًا معتمدة.{'\n'}
          نصوص الآيات: Tanzil Quran Text (Uthmani v1.1) برخصة CC BY 3.0 — Tanzil Project (tanzil.net).{'\n'}
          تلاوة الآيات (عند إضافتها): بصوت مشاري راشد العفاسي عبر AlQuran Cloud / Islamic Network، وتظل حقوق التلاوة لصاحبها.
        </Text>
      </Card>

      <Modal visible={showBackup} transparent animationType="fade" onRequestClose={() => setShowBackup(false)}>
        <View style={s.modalBg}>
          <View style={s.modalCard}>
            <Text style={{ fontSize: 18 * scale, fontWeight: '800', color: colors.text }}>النسخة الاحتياطية</Text>
            <Text style={{ fontSize: 13 * scale, color: colors.muted }}>{backupEncrypted ? 'نسخة مشفّرة 🔐 — لا يمكن قراءتها دون كلمة السر. احفظ كلمة السر في مكان آمن؛ لا يمكن استعادتها إن نُسيت.' : 'احفظ هذا النص في مكان آمن. يحتوي اسم الطفل وكتاباته، ولا يحتوي على الرقم السري.'}</Text>
            <TextInput accessibilityLabel="نص النسخة الاحتياطية" style={[s.input, { fontSize: 11 * scale, minHeight: 160 }]} multiline value={backupText} editable={false} />
            <PrimaryButton label="نسخ النسخة" onPress={async () => {
              if (Platform.OS === 'web') { try { await (globalThis as { navigator?: { clipboard?: { writeText: (t: string) => Promise<void> } } }).navigator?.clipboard?.writeText(backupText); setMsg('تم نسخ النسخة الاحتياطية'); } catch { setMsg('انسخ النص يدويًا من النافذة'); } }
              else await Share.share({ message: backupText });
            }} />
            <PrimaryButton label="إغلاق" color={colors.orange} onPress={() => setShowBackup(false)} />
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}
const s = StyleSheet.create({
  wrap: { padding: spacing.lg, gap: spacing.md, backgroundColor: colors.bg, flexGrow: 1 },
  lockWrap: { flex: 1, padding: spacing.lg, gap: spacing.md, backgroundColor: colors.bg, justifyContent: 'center' },
  input: { backgroundColor: colors.card, borderRadius: radii.button, padding: 14, textAlign: 'center', minHeight: MIN_TOUCH, color: colors.text, borderWidth: 1, borderColor: colors.border },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm },
  rowWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  bars: { flexDirection: 'row', alignItems: 'flex-end', gap: 4, height: 56 },
  barCol: { alignItems: 'center', gap: 2, flex: 1 },
  bar: { width: '70%', borderRadius: 4 },
  modalBg: { flex: 1, backgroundColor: 'rgba(30,41,59,0.55)', alignItems: 'center', justifyContent: 'center', padding: spacing.lg },
  modalCard: { backgroundColor: colors.card, borderRadius: radii.card, padding: spacing.lg, gap: spacing.md, width: '100%', maxWidth: 520 },
});
