// PIN gate shared by the parent tools (audio review, field test,
// Recovery «اقرأ للطفل» card). SECURITY_PARENT_01 §6.1/§7.2–7.3:
//  - Adult-first setup: PIN creation is reachable only behind a 3s
//    long-press adult barrier + entry/confirm of exactly 4 digits.
//    A child's first tap can never set the PIN (H2).
//  - Shared lock-session: background / 120s idle / leaving the parent
//    area relocks everywhere at once (H3).
//  - 5 failures → 60s lockout with a visible countdown.
//  - Forgot PIN: export-first, then type «مسح» + long-press wipe.
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { View, Text, TextInput, StyleSheet, ScrollView, Platform, Share } from 'react-native';
import { colors, radii, spacing, MIN_TOUCH } from '../theme/colors';
import { ScreenHeader, PrimaryButton, Card } from './ui';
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
  const [exported, setExported] = useState(false);
  const lockoutTimer = useRef<ReturnType<typeof setInterval> | null>(null);

  const refreshMode = useCallback(async () => {
    const exists = await hasParentPin();
    setMode(exists ? 'locked' : 'setup-barrier');
  }, []);

  useEffect(() => {
    void refreshMode();
  }, [refreshMode]);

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

  async function doExportFirst() {
    const json = await exportBackup();
    setExported(true);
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
        setMsg('تم تنزيل النسخة الاحتياطية — احفظها في مكان آمن');
        return;
      } catch {
        /* fall through to share */
      }
    }
    await Share.share({ message: json });
    setMsg('تمت مشاركة النسخة الاحتياطية — احفظها في مكان آمن');
  }

  async function doWipe() {
    if (!isWipeConfirmText(wipeText)) {
      setMsg('اكتب كلمة «مسح» أولًا للتأكيد');
      return;
    }
    await wipeForPinReset();
    session.lock();
    setWipeText('');
    setExported(false);
    setMsg('تم المسح. أنشئ رقمًا سريًا جديدًا للبدء من جديد');
    await refreshMode();
  }

  const sessionValid = session.unlocked && (!requireFreshAuth || !session.needsReauth());

  if (sessionValid) {
    return (
      <>
        <RelockOnLeave />
        {children}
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
              ⚠️ لا يمكن استرجاع الرقم نفسه. الاستعادة تمسح الرقم السري وكل تقدم الطفل على هذا الجهاز. صدّر نسخة احتياطية أولًا إن أردت الاحتفاظ بالتقدم.
            </Text>
            <PrimaryButton label="📤 صدّر نسخة احتياطية أولًا" color={colors.sky} onPress={() => void doExportFirst()} />
            {exported && (
              <Text style={[s.body, { fontSize: 14 * scale, color: colors.success }]}>
                ✅ تم تصدير النسخة. بعد المسح يمكنك استعادتها من لوحة ولي الأمر.
              </Text>
            )}
            <TextInput
              accessibilityLabel="اكتب كلمة مسح للتأكيد"
              style={[s.input, { fontSize: 18 * scale }]}
              value={wipeText}
              onChangeText={setWipeText}
              placeholder="اكتب: مسح"
              placeholderTextColor={colors.muted}
            />
            <LongPressBarrier
              scale={scale}
              label="اضغط مطوّلًا للمسح والبدء من جديد"
              danger
              onPass={() => void doWipe()}
            />
            <PrimaryButton
              label="إلغاء"
              color={colors.muted}
              onPress={() => {
                setMode('locked');
                setMsg('');
              }}
            />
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

/** 3-second press-and-hold adult barrier (H2 setup + forgot-PIN wipe). */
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
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  function start() {
    setHolding(true);
    timer.current = setTimeout(() => {
      setHolding(false);
      onPass();
    }, ADULT_LONG_PRESS_MS);
  }
  function cancel() {
    setHolding(false);
    if (timer.current) clearTimeout(timer.current);
  }

  return (
    <View
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint="اضغط مطوّلًا ثلاث ثوانٍ للمتابعة"
      style={[s.longPress, danger && s.longPressDanger, holding && s.longPressActive]}
      onTouchStart={start}
      onTouchEnd={cancel}
      onTouchCancel={cancel}
    >
      <Text style={{ fontSize: 16 * scale, fontWeight: '800', color: '#fff', textAlign: 'center' }}>
        {holding ? '⏳ استمر بالضغط…' : label}
      </Text>
    </View>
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
});
