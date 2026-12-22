// PIN gate shared by the parent tools (audio review, field test,
// Recovery «اقرأ للطفل» card). SECURITY_PARENT_01 §6.1/§7.2–7.3:
//  - Adult-first setup: PIN creation is reachable only behind a 3s
//    long-press adult barrier + entry/confirm of exactly 4 digits.
//    A child's first tap can never set the PIN (H2).
//  - Shared lock-session: background / 120s idle / leaving the parent
//    area relocks everywhere at once (H3).
//  - 5 failures → 60s lockout with a visible countdown.
//  - Forgot PIN (re-audit M-A): export exists ONLY inside one atomic
//    commit — type «مسح» first, then a single long-press exports and
//    immediately wipes. There is no standalone export and no
//    cancellable state after an export, so holding the device can
//    never yield a backup without paying the wipe.
//  - Activity (re-audit M-C): touches inside the unlocked parent area
//    refresh the idle clock via session.touch().
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { View, Text, TextInput, StyleSheet, ScrollView, Platform, Share, Pressable } from 'react-native';
import { colors, radii, spacing, MIN_TOUCH } from '../theme/colors';
import { ScreenHeader, PrimaryButton, Card, ChoiceButton } from './ui';
import { useTextScale } from './hooks';
import {
  hasParentPin,
  setParentPin,
  checkParentPinGuarded,
  exportBackup,
  wipeForPinReset,
} from './engineAdapter';
import { useParentSession, RelockOnLeave } from './ParentSession';
import {
  ADULT_LONG_PRESS_MS,
  forgotWipeSteps,
  isWipeConfirmText,
  sanitizePinInput,
  validatePinSetup,
} from '../engine/parentSession';

type GateMode = 'loading' | 'locked' | 'setup-barrier' | 'setup' | 'forgot';

export default function ParentPinGate({
  title,
  children,
  requireFreshAuth = false,
}: {
  title: string;
  children: ReactNode;
  /** Sub-tools re-ask for the PIN when the unlock is older than 5 min. */
  requireFreshAuth?: boolean;
}) {
  const scale = useTextScale();
  const session = useParentSession();
  const [mode, setMode] = useState<GateMode>('loading');
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [msg, setMsg] = useState('');
  const [lockoutSec, setLockoutSec] = useState(0);
  const [wipeText, setWipeText] = useState('');
  const [wantExport, setWantExport] = useState(true);
  const [committing, setCommitting] = useState(false);
  const lockoutTimer = useRef<ReturnType<typeof setInterval> | null>(null);

  const refreshMode = useCallback(async () => {
    const exists = await hasParentPin();
    setMode(exists ? 'locked' : 'setup-barrier');
  }, []);

  useEffect(() => {
    void refreshMode();
  }, [refreshMode]);

  // Re-derive the gate mode whenever the session (re)locks: after PIN
  // setup + unlock, `mode` still says 'setup', so a later lock would
  // otherwise show the setup form again and let anyone overwrite the
  // PIN without knowing the current one. A locked gate with an
  // existing PIN must always present the unlock form.
  useEffect(() => {
    if (!session.unlocked) {
      setPin('');
      setConfirmPin('');
      void refreshMode();
    }
  }, [session.unlocked, refreshMode]);

  useEffect(() => {
    return () => {
      if (lockoutTimer.current) clearInterval(lockoutTimer.current);
    };
  }, []);

  function startCountdown(sec: number) {
    setLockoutSec(sec);
    if (lockoutTimer.current) clearInterval(lockoutTimer.current);
    lockoutTimer.current = setInterval(() => {
      setLockoutSec((s) => {
        if (s <= 1) {
          if (lockoutTimer.current) clearInterval(lockoutTimer.current);
          return 0;
        }
        return s - 1;
      });
    }, 1000);
  }

  async function submitUnlock() {
    if (lockoutSec > 0) return;
    if (pin.length !== 4) {
      setMsg('أدخل الرقم السري (4 أرقام)');
      return;
    }
    const res = await checkParentPinGuarded(pin);
    setPin('');
    if (res.ok) {
      session.unlock();
      setMsg('');
    } else if (res.locked) {
      setMsg('محاولات كثيرة خاطئة — أُقفلت اللوحة مؤقتًا لحمايتها');
      startCountdown(res.retryAfterSec);
    } else {
      setMsg('الرقم السري غير صحيح');
    }
  }

  async function submitSetup() {
    const err = validatePinSetup(pin, confirmPin);
    if (err === 'format') {
      setMsg('الرقم السري يجب أن يكون 4 أرقام بالضبط');
      return;
    }
    if (err === 'mismatch') {
      setMsg('الرقمان غير متطابقين — حاول مرة أخرى');
      return;
    }
    const ok = await setParentPin(pin);
    setPin('');
    setConfirmPin('');
    if (ok) {
      session.unlock();
      setMsg('');
    } else {
      setMsg('تعذّر حفظ الرقم — تأكد أنه 4 أرقام');
    }
  }

  /** Delivers the backup file (web download or native share sheet). */
  async function deliverExport(json: string): Promise<void> {
    if (Platform.OS === 'web') {
      try {
        const doc = (globalThis as { document?: { createElement: (t: string) => { href: string; download: string; click: () => void } } }).document;
        if (!doc) throw new Error('no document');
        const blob = new Blob([json], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = doc.createElement('a');
        a.href = url;
        a.download = 'heroes-academy-backup.json';
        a.click();
        URL.revokeObjectURL(url);
        return;
      } catch {
        /* fall through to share */
      }
    }
    await Share.share({ message: json });
  }

  /**
   * M-A atomic commit: the ONLY path that can produce a forgot-PIN
   * export. Requires the typed «مسح» confirmation (forgotWipeSteps
   * authorizes nothing before it), then — in one uncancellable run —
   * exports (when chosen) and immediately wipes. Even if delivering
   * the export fails or the share sheet is dismissed, the wipe still
   * completes: no usable export-without-wipe state can remain.
   */
  async function doForgotCommit() {
    const steps = forgotWipeSteps(wipeText, wantExport);
    if (steps.length === 0) {
      setMsg('اكتب كلمة «مسح» أولًا للتأكيد');
      return;
    }
    if (committing) return;
    setCommitting(true);
    setMsg(wantExport ? 'جارٍ التصدير ثم المسح…' : 'جارٍ المسح…');
    let exportNote = '';
    try {
      if (steps.includes('export')) {
        const json = await exportBackup();
        try {
          await deliverExport(json);
          exportNote = 'تم تصدير النسخة الاحتياطية. ';
        } catch {
          exportNote = 'تعذّر تسليم النسخة الاحتياطية. ';
        }
      }
    } catch {
      exportNote = 'تعذّر إنشاء النسخة الاحتياطية. ';
    }
    // The wipe is part of the same commit — it runs unconditionally.
    await wipeForPinReset();
    session.lock();
    setWipeText('');
    setWantExport(true);
    setCommitting(false);
    setMsg(`${exportNote}تم المسح. أنشئ رقمًا سريًا جديدًا للبدء من جديد`);
    await refreshMode();
  }

  const sessionValid = session.unlocked && (!requireFreshAuth || !session.needsReauth());

  if (sessionValid) {
    return (
      <>
        <RelockOnLeave />
        {/* M-C: any touch inside the unlocked parent area is activity —
            the 120s relock is idle-based, not absolute from unlock. */}
        <View style={{ flex: 1 }} onTouchStart={session.touch} onTouchMove={session.touch}>
          {children}
        </View>
      </>
    );
  }

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content}>
      <ScreenHeader title={title} />
      <Card>
        <Text style={[s.body, { fontSize: 16 * scale }]}>
          🔒 هذه الأداة لولي الأمر فقط، ومحمية بالرقم السري.
        </Text>

        {mode === 'loading' && (
          <Text style={[s.body, { fontSize: 15 * scale }]}>جارٍ التحقق…</Text>
        )}

        {mode === 'setup-barrier' && (
          <>
            <Text style={[s.body, { fontSize: 15 * scale }]}>
              لم يُنشأ رقم سري بعد. إنشاء الرقم خطوة للبالغين فقط: اضغط مطوّلًا على الزر التالي 3 ثوانٍ للمتابعة.
            </Text>
            <LongPressBarrier
              scale={scale}
              label="👨‍👩‍👧 أنا ولي الأمر — اضغط مطوّلًا للإعداد"
              onPass={() => {
                setMode('setup');
                setMsg('');
              }}
            />
          </>
        )}

        {mode === 'setup' && (
          <>
            <Text style={[s.body, { fontSize: 15 * scale }]}>
              أنشئ رقمًا سريًا من 4 أرقام لحماية لوحة ولي الأمر وأدوات الصوت والتنزيلات. لا يوجد رقم افتراضي. إن نسيته لاحقًا ستُمسح بيانات التقدم بعد تأكيد قوي.
            </Text>
            <TextInput
              accessibilityLabel="الرقم السري الجديد"
              style={[s.input, { fontSize: 22 * scale }]}
              keyboardType="numeric"
              secureTextEntry
              maxLength={4}
              value={pin}
              onChangeText={(t) => setPin(sanitizePinInput(t))}
              placeholder="••••"
              placeholderTextColor={colors.muted}
            />
            <TextInput
              accessibilityLabel="تأكيد الرقم السري"
              style={[s.input, { fontSize: 22 * scale }]}
              keyboardType="numeric"
              secureTextEntry
              maxLength={4}
              value={confirmPin}
              onChangeText={(t) => setConfirmPin(sanitizePinInput(t))}
              placeholder="••••"
              placeholderTextColor={colors.muted}
            />
            <PrimaryButton label="حفظ الرقم والمتابعة" onPress={() => void submitSetup()} />
          </>
        )}

        {mode === 'locked' && (
          <>
            <TextInput
              accessibilityLabel="الرقم السري"
              style={[s.input, { fontSize: 22 * scale }]}
              keyboardType="numeric"
              secureTextEntry
              maxLength={4}
              value={pin}
              onChangeText={(t) => setPin(sanitizePinInput(t))}
              placeholder="••••"
              placeholderTextColor={colors.muted}
              editable={lockoutSec === 0}
            />
            {lockoutSec > 0 ? (
              <Text accessibilityRole="alert" style={[s.msg, { fontSize: 15 * scale }]}>
                حاول بعد {lockoutSec} ثانية
              </Text>
            ) : (
              <PrimaryButton label="فتح" onPress={() => void submitUnlock()} />
            )}
            <PrimaryButton
              label="نسيت الرقم السري؟"
              color={colors.orange}
              onPress={() => {
                setMode('forgot');
                setMsg('');
              }}
            />
          </>
        )}

        {mode === 'forgot' && (
          <>
            <Text style={[s.body, { fontSize: 15 * scale }]}>
              ⚠️ لا يمكن استرجاع الرقم نفسه. الاستعادة تمسح الرقم السري وكل تقدم الطفل على هذا الجهاز. التصدير والمسح إجراء واحد لا ينفصل: اكتب «مسح» أولًا، ثم اضغط مطوّلًا — عندها تُصدَّر النسخة ويُمسح الجهاز فورًا دون إمكانية إلغاء بينهما. الإلغاء قبل ذلك لا يُصدّر شيئًا.
            </Text>
            <ChoiceButton
              label="📤 تصدير نسخة احتياطية ثم مسح"
              state={wantExport ? 'selected' : 'idle'}
              onPress={() => setWantExport(true)}
            />
            <ChoiceButton
              label="🗑️ مسح دون تصدير"
              state={!wantExport ? 'selected' : 'idle'}
              onPress={() => setWantExport(false)}
            />
            <TextInput
              accessibilityLabel="اكتب كلمة مسح للتأكيد"
              style={[s.input, { fontSize: 18 * scale }]}
              value={wipeText}
              onChangeText={setWipeText}
              placeholder="اكتب: مسح"
              placeholderTextColor={colors.muted}
              editable={!committing}
            />
            {isWipeConfirmText(wipeText) && !committing ? (
              <LongPressBarrier
                scale={scale}
                label={wantExport ? 'اضغط مطوّلًا: تصدير ثم مسح فورًا' : 'اضغط مطوّلًا للمسح والبدء من جديد'}
                danger
                onPass={() => void doForgotCommit()}
              />
            ) : (
              <Text style={[s.body, { fontSize: 14 * scale, color: colors.muted }]}>
                {committing ? '⏳ جارٍ التنفيذ — لا يمكن الإلغاء الآن…' : 'اكتب «مسح» لتفعيل زر التنفيذ.'}
              </Text>
            )}
            {!committing && (
              <PrimaryButton
                label="إلغاء (دون أي تصدير أو مسح)"
                color={colors.muted}
                onPress={() => {
                  setMode('locked');
                  setWipeText('');
                  setWantExport(true);
                  setMsg('');
                }}
              />
            )}
          </>
        )}

        {msg ? (
          <Text accessibilityRole="alert" style={[s.msg, { fontSize: 15 * scale }]}>
            {msg}
          </Text>
        ) : null}
      </Card>
    </ScrollView>
  );
}

/**
 * 3-second press-and-hold adult barrier (H2 setup + forgot-PIN wipe).
 * QA-010: the hold works with touch, mouse AND keyboard — Pressable
 * press-in/out covers touch+mouse; a focused Space/Enter hold (web)
 * covers keyboard-only parents. The 3s duration is unchanged.
 */
function LongPressBarrier({
  scale,
  onPass,
  label = 'اضغط هنا مطوّلًا 3 ثوانٍ',
  danger = false,
}: {
  scale: number;
  onPass: () => void;
  label?: string;
  danger?: boolean;
}) {
  const [holding, setHolding] = useState(false);
  const [focused, setFocused] = useState(false);
  // Meeting 005: visible hold progress — a plain tap used to do
  // nothing with no feedback, so the gate read as broken. The bar +
  // countdown show the hold working; releasing early explains itself.
  const [progress, setProgress] = useState(0);
  const [releasedEarly, setReleasedEarly] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const ticker = useRef<ReturnType<typeof setInterval> | null>(null);
  const holdingRef = useRef(false);

  function stopTimers() {
    if (timer.current) clearTimeout(timer.current);
    if (ticker.current) clearInterval(ticker.current);
    timer.current = null;
    ticker.current = null;
  }
  function start() {
    if (holdingRef.current) return;
    holdingRef.current = true;
    setHolding(true);
    setReleasedEarly(false);
    setProgress(0);
    const startedAt = Date.now();
    ticker.current = setInterval(() => {
      setProgress(Math.min(1, (Date.now() - startedAt) / ADULT_LONG_PRESS_MS));
    }, 50);
    timer.current = setTimeout(() => {
      holdingRef.current = false;
      setHolding(false);
      setProgress(1);
      stopTimers();
      onPass();
    }, ADULT_LONG_PRESS_MS);
  }
  function cancel() {
    if (holdingRef.current) setReleasedEarly(true);
    holdingRef.current = false;
    setHolding(false);
    setProgress(0);
    stopTimers();
  }
  useEffect(() => stopTimers, []);

  // Keyboard hold (web): while the barrier is focused, holding Space or
  // Enter runs the same 3s timer; releasing early cancels it.
  useEffect(() => {
    if (Platform.OS !== 'web' || !focused) return;
    interface HoldKeyEvent {
      key: string;
      repeat?: boolean;
      preventDefault: () => void;
    }
    interface HoldDoc {
      addEventListener: (type: string, fn: (e: HoldKeyEvent) => void) => void;
      removeEventListener: (type: string, fn: (e: HoldKeyEvent) => void) => void;
    }
    const doc = (globalThis as { document?: HoldDoc }).document;
    if (!doc) return;
    const isHoldKey = (e: HoldKeyEvent) => e.key === ' ' || e.key === 'Enter';
    const down = (e: HoldKeyEvent) => {
      if (!isHoldKey(e)) return;
      e.preventDefault();
      if (!e.repeat) start();
    };
    const up = (e: HoldKeyEvent) => {
      if (!isHoldKey(e)) return;
      e.preventDefault();
      cancel();
    };
    doc.addEventListener('keydown', down);
    doc.addEventListener('keyup', up);
    return () => {
      doc.removeEventListener('keydown', down);
      doc.removeEventListener('keyup', up);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focused]);

  return (
    <Pressable
      focusable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint="اضغط مطوّلًا ثلاث ثوانٍ للمتابعة — باللمس أو الفأرة أو مفتاح المسافة"
      accessibilityState={{ selected: holding }}
      style={[s.longPress, danger && s.longPressDanger, holding && s.longPressActive, focused && s.longPressFocused]}
      onPressIn={start}
      onPressOut={cancel}
      onFocus={() => setFocused(true)}
      onBlur={() => {
        setFocused(false);
        cancel();
      }}
    >
      <Text style={{ fontSize: 16 * scale, fontWeight: '800', color: '#fff', textAlign: 'center' }}>
        {holding
          ? `⏳ استمر بالضغط… ${Math.max(1, Math.ceil((1 - progress) * (ADULT_LONG_PRESS_MS / 1000)))}`
          : label}
      </Text>
      <View
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel="تقدم الضغط المطوّل"
        accessibilityValue={{ min: 0, max: 100, now: Math.round(progress * 100) }}
        style={s.holdTrack}
      >
        <View testID="hold-progress-fill" style={[s.holdFill, { width: `${Math.round(progress * 100)}%` }]} />
      </View>
      <Text style={{ fontSize: 12 * scale, fontWeight: '600', color: '#EDE9FE', textAlign: 'center' }}>
        {releasedEarly && !holding
          ? 'واصل الضغط 3 ثوانٍ كاملة دون رفع إصبعك'
          : 'باللمس أو الفأرة أو اضغط مطوّلًا على المسافة'}
      </Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing.lg, gap: spacing.md },
  body: { color: colors.text, lineHeight: 24 },
  input: {
    backgroundColor: colors.card,
    borderRadius: radii.button,
    padding: 14,
    textAlign: 'center',
    minHeight: MIN_TOUCH,
    color: colors.text,
    borderWidth: 1,
    borderColor: colors.border,
  },
  msg: { color: colors.danger, textAlign: 'center', fontWeight: '700' },
  longPress: {
    minHeight: 56,
    borderRadius: radii.button,
    backgroundColor: colors.violet,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.md,
  },
  longPressDanger: { backgroundColor: colors.danger },
  longPressActive: { opacity: 0.75 },
  longPressFocused: { borderWidth: 3, borderColor: '#FDE68A' },
  holdTrack: {
    alignSelf: 'stretch', height: 10, borderRadius: 5, marginTop: 8,
    backgroundColor: 'rgba(255,255,255,0.35)', overflow: 'hidden',
  },
  holdFill: { height: '100%', borderRadius: 5, backgroundColor: '#FDE68A' },
});
