import { useEffect, useRef, useState, type ReactNode } from 'react';
import { View, Text, Pressable, StyleSheet, Modal, Animated } from 'react-native';
import { router } from 'expo-router';
import { colors, radii, spacing, MIN_TOUCH, WORLD_THEMES, type WorldTheme } from '../theme/colors';
import { useTextScale, useSpeak, useSessionSettings, useParentPreview, useSettings } from './hooks';
import { getHint, getRevealHint, HINT_LEVELS, STAGE_LABELS_AR, LESSON_STAGES, shouldSuggestBreak, type HintContext, type MasteryStateName } from './engineAdapter';
import Hero from './Hero';

/** Banner shown while a parent previews the child experience (nothing is saved). */
export function PreviewBanner() {
  const scale = useTextScale();
  const preview = useParentPreview();
  if (!preview) return null;
  return (
    <View style={s.previewBanner} accessibilityRole="text" accessibilityLabel="وضع المعاينة: لا يُحفظ أي تقدم">
      <Text style={{ fontSize: 14 * scale, fontWeight: '800', color: colors.text, textAlign: 'center' }}>👀 وضع المعاينة — لا يُحفظ أي تقدم</Text>
    </View>
  );
}

/**
 * Gentle session-break suggestion: after breakAfterMinutes of continuous
 * learning the child may continue or rest on a calm screen. Never blocks
 * learning permanently and never punishes.
 */
export function SessionBreakGuard() {
  const scale = useTextScale();
  const settings = useSessionSettings();
  const sessionStart = useRef(Date.now());
  const lastBreak = useRef<number | undefined>(undefined);
  const [suggest, setSuggest] = useState(false);
  const [resting, setResting] = useState(false);
  useEffect(() => {
    const t = setInterval(() => {
      if (!resting && shouldSuggestBreak(sessionStart.current, Date.now(), settings, lastBreak.current)) setSuggest(true);
    }, 30000);
    return () => clearInterval(t);
  }, [settings, resting]);
  function continueLearning() {
    lastBreak.current = Date.now();
    setSuggest(false);
  }
  function rest() {
    setSuggest(false);
    setResting(true);
  }
  function resume() {
    lastBreak.current = Date.now();
    sessionStart.current = Date.now();
    setResting(false);
  }
  if (resting) {
    return (
      <Modal visible transparent animationType="fade" onRequestClose={resume}>
        <View style={s.restBg}>
          <Hero mood="rest" size={84} />
          <Text style={{ fontSize: 24 * scale, fontWeight: '800', color: colors.text, textAlign: 'center' }}>وقت راحة يا بطل</Text>
          <Text style={{ fontSize: 16 * scale, color: colors.muted, textAlign: 'center' }}>خذ نفسًا عميقًا، اشرب ماء، وحرّك يديك قليلًا.</Text>
          <Pressable focusable accessibilityLabel="متابعة التعلم بعد الراحة" accessibilityRole="button" style={s.primaryBtn} onPress={resume}>
            <Text style={{ fontSize: 17 * scale, fontWeight: '800', color: '#fff' }}>أنا جاهز، تابع</Text>
          </Pressable>
        </View>
      </Modal>
    );
  }
  return (
    <Modal visible={suggest} transparent animationType="fade" onRequestClose={continueLearning}>
      <View style={s.modalBg}>
        <View style={s.modalCard}>
          <Text style={{ fontSize: 20 * scale, fontWeight: '800', color: colors.text, textAlign: 'center' }}>🌿 تعلّمت بجدّ لفترة</Text>
          <Text style={{ fontSize: 16 * scale, color: colors.text, textAlign: 'center' }}>ما رأيك في استراحة قصيرة؟ عقلك سيتذكر أفضل بعدها.</Text>
          <Pressable focusable accessibilityLabel="أخذ استراحة قصيرة" accessibilityRole="button" style={s.primaryBtn} onPress={rest}>
            <Text style={{ fontSize: 17 * scale, fontWeight: '800', color: '#fff' }}>استراحة قصيرة</Text>
          </Pressable>
          <Pressable focusable accessibilityLabel="متابعة التعلم الآن" accessibilityRole="button" style={s.secondaryBtn} onPress={continueLearning}>
            <Text style={{ fontSize: 17 * scale, fontWeight: '800', color: colors.text }}>أكمل قليلًا</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

/** عزل النصوص المختلطة (أرقام/إنجليزية داخل العربية) بعلامات Unicode. */
export function isolate(text: string): string {
  return text.replace(/([A-Za-z0-9][A-Za-z0-9 .+\-×÷=<>/%]*)/g, '\u2066$1\u2069');
}
export function BidiText({ children, style }: { children: string; style?: object }) {
  return <Text style={style}>{isolate(children)}</Text>;
}

export function BackButton({ onPress, label = 'رجوع' }: { onPress?: () => void; label?: string }) {
  const scale = useTextScale();
  return (
    <Pressable focusable accessibilityLabel={label} accessibilityRole="button" onPress={onPress ?? (() => router.back())} style={s.backBtn}>
      <Text style={{ fontSize: 17 * scale, fontWeight: '800', color: colors.violet }}>⬅️ {label}</Text>
    </Pressable>
  );
}

/**
 * One-tap escape to the child home from any depth (Fariss 2026-12-21:
 * pages felt like a maze). Always visible beside Back on child screens.
 */
export function HomeButton() {
  const scale = useTextScale();
  return (
    <Pressable focusable accessibilityLabel="الصفحة الرئيسية" accessibilityRole="button" accessibilityHint="يرجع بك إلى الصفحة الرئيسية مباشرة" onPress={() => router.replace('/home' as never)} style={s.backBtn}>
      <Text style={{ fontSize: 17 * scale, fontWeight: '800', color: colors.violet }}>🏠 الرئيسية</Text>
    </Pressable>
  );
}

// Meeting 004: home lives in the persistent BottomBar, so the header
// keeps only Back + title + audio (no clipped title on phones).
export function ScreenHeader({ title, instructionAr, onBack, showBack = true, speakEnglishText, theme }: { title: string; instructionAr?: string; onBack?: () => void; showBack?: boolean; speakEnglishText?: string; theme?: WorldTheme }) {
  const scale = useTextScale();
  const speak = useSpeak();
  // Meeting 005: instructions speak through clips only — never device
  // TTS. Pre-check the clip; without one the header shows the honest
  // «قيد التسجيل» state instead of an enabled-but-silent 🔊 button.
  const instrText = speakEnglishText ?? instructionAr;
  const instrLang: 'ar' | 'en' = speakEnglishText ? 'en' : 'ar';
  const [instrClip, setInstrClip] = useState<boolean | null>(null);
  const [instrMissing, setInstrMissing] = useState(false);
  useEffect(() => {
    let live = true;
    setInstrClip(null);
    setInstrMissing(false);
    if (instrText) {
      void speak.hasInstructionClip(instrText, instrLang).then((ok) => { if (live) setInstrClip(ok); });
    }
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [instrText, instrLang]);
  const showMissing = !!instructionAr && (instrClip === false || instrMissing);
  return (
    <View>
    <View style={s.header}>
      {showBack ? (
        <BackButton onPress={onBack} />
      ) : <View style={{ width: MIN_TOUCH }} />}
      <Text accessibilityRole="header" numberOfLines={1} style={{ flex: 1, flexShrink: 1, textAlign: 'center', fontSize: 20 * scale, fontWeight: '800', color: colors.text }}>{title}</Text>
      {instructionAr && instrClip !== false ? (
        <Pressable focusable accessibilityLabel="اسمع التعليمات" accessibilityRole="button" style={s.audioBtn}
          onPress={() => {
            void speak.speakInstruction(instrText as string, instrLang).then((r) => {
              if (r === 'no-clip' || r === 'gate-blocked') setInstrMissing(true);
            });
          }}>
          <Text style={{ fontSize: 20 }}>🔊</Text>
        </Pressable>
      ) : <View style={{ width: MIN_TOUCH }} />}
    </View>
    {showMissing ? (
      <Text accessibilityRole="text" accessibilityLabel="صوت التعليمات قيد التسجيل"
        style={{ fontSize: 13 * scale, fontWeight: '700', color: colors.muted, textAlign: 'center', paddingBottom: spacing.xs }}>
        🔇 صوت التعليمات قيد التسجيل
      </Text>
    ) : null}
    {theme && (
      <View style={[s.themeBanner, { backgroundColor: theme.banner, borderColor: theme.accent }]} accessibilityLabel={`زخرفة ${title}`}>
        <Text style={{ fontSize: 20 * scale, textAlign: 'center' }}>{theme.art}</Text>
      </View>
    )}
    </View>
  );
}

/** Theme for a skill domain, so lesson screens vary their accent by world. */
export function themeForDomain(domain: string): WorldTheme {
  return WORLD_THEMES[domain] ?? WORLD_THEMES.home;
}

export type ChoiceState = 'idle' | 'selected' | 'correct' | 'wrong' | 'disabled';
export function ChoiceButton({ label, state = 'idle', onPress, accessibilityLabel, big }: { label: string; state?: ChoiceState; onPress?: () => void; accessibilityLabel?: string; big?: boolean }) {
  const scale = useTextScale();
  const { reduceMotion } = useSettings();
  const press = useRef(new Animated.Value(1)).current;
  const pop = useRef(new Animated.Value(1)).current;
  const wiggle = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduceMotion) return;
    if (state === 'correct') {
      Animated.sequence([
        Animated.spring(pop, { toValue: 1.14, friction: 3, useNativeDriver: true }),
        Animated.spring(pop, { toValue: 1, friction: 5, useNativeDriver: true }),
      ]).start();
    }
    if (state === 'wrong') {
      // Gentle, non-punishing wiggle — never a harsh shake.
      Animated.sequence([
        Animated.timing(wiggle, { toValue: 5, duration: 70, useNativeDriver: true }),
        Animated.timing(wiggle, { toValue: -5, duration: 90, useNativeDriver: true }),
        Animated.timing(wiggle, { toValue: 0, duration: 80, useNativeDriver: true }),
      ]).start();
    }
  }, [state, reduceMotion, pop, wiggle]);
  // QA-011: no ✗ for a child — a gentle retry mark instead (games spec).
  const mark = state === 'correct' ? ' ✓' : state === 'wrong' ? ' ↻' : '';
  const star = state === 'correct' ? ' ⭐' : '';
  return (
    <Animated.View style={{ transform: [{ scale: Animated.multiply(press, pop) }, { translateX: wiggle }] }}>
      <Pressable focusable
        accessibilityLabel={accessibilityLabel ?? label}
        accessibilityRole="button"
        accessibilityState={{ selected: state === 'selected' || state === 'correct', disabled: state === 'disabled' }}
        disabled={state === 'disabled'}
        onPress={onPress}
        onPressIn={() => { if (!reduceMotion) Animated.spring(press, { toValue: 0.94, friction: 6, useNativeDriver: true }).start(); }}
        onPressOut={() => { if (!reduceMotion) Animated.spring(press, { toValue: 1, friction: 5, useNativeDriver: true }).start(); }}
        style={[s.choice, state === 'correct' && s.choiceCorrect, state === 'wrong' && s.choiceWrong, state === 'selected' && s.choiceSelected, state === 'disabled' && s.choiceDisabled]}>
        <Text style={{ fontSize: (big ? 28 : 19) * scale, fontWeight: '800', color: colors.text, textAlign: 'center' }}>{isolate(label)}{mark}{star}</Text>
      </Pressable>
    </Animated.View>
  );
}

/** XP/number counter that counts up instead of jumping. */
export function CountUpText({ value, style }: { value: number; style?: object }) {
  const { reduceMotion } = useSettings();
  const [display, setDisplay] = useState(reduceMotion ? value : 0);
  const anim = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduceMotion) { setDisplay(value); return; }
    const id = anim.addListener(({ value: v }) => setDisplay(Math.round(v)));
    Animated.timing(anim, { toValue: value, duration: 700, useNativeDriver: false }).start();
    return () => anim.removeListener(id);
  }, [value, reduceMotion, anim]);
  return <Text style={style}>{display}</Text>;
}

/** Animated progress bar (fill animates; static under reduceMotion). */
export function AnimatedProgressBar({ ratio, color = colors.success }: { ratio: number; color?: string }) {
  const { reduceMotion } = useSettings();
  const fill = useRef(new Animated.Value(reduceMotion ? ratio : 0)).current;
  useEffect(() => {
    if (reduceMotion) { fill.setValue(ratio); return; }
    Animated.timing(fill, { toValue: Math.max(0, Math.min(1, ratio)), duration: 600, useNativeDriver: false }).start();
  }, [ratio, reduceMotion, fill]);
  const width = fill.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] });
  return (
    <View style={s.progressTrack} accessibilityLabel={`تقدم ${Math.round(ratio * 100)} بالمئة`}>
      <Animated.View style={[s.progressFill, { width, backgroundColor: color }]} />
    </View>
  );
}

export function HintBox({ ctx, resetKey, onHintLevelChange, onReveal, locked, lockedMessageAr }: {
  ctx: HintContext; resetKey: string; onHintLevelChange?: (level: number) => void; onReveal?: () => void; locked?: boolean; lockedMessageAr?: string;
}) {
  const scale = useTextScale();
  const [level, setLevel] = useState(0);
  const [revealed, setRevealed] = useState(false);
  useEffect(() => { setLevel(0); setRevealed(false); onHintLevelChange?.(0); }, [resetKey]); // eslint-disable-line react-hooks/exhaustive-deps
  if (locked) return <Text style={{ fontSize: 15 * scale, color: colors.muted, textAlign: 'center' }}>{lockedMessageAr ?? 'حاول بنفسك أولًا، وستظهر المساعدة عند الحاجة'}</Text>;
  const hint = level > 0 ? getHint(level, ctx) : null;
  return (
    <View style={s.hintWrap}>
      {level < HINT_LEVELS && (
        <Pressable focusable accessibilityLabel="مساعدة" accessibilityRole="button" style={s.hintBtn}
          onPress={() => { const next = level + 1; setLevel(next); onHintLevelChange?.(next); }}>
          <Text style={{ fontSize: 16 * scale, fontWeight: '800', color: colors.text }}>💡 مساعدة{level > 0 ? ` (${level}/${HINT_LEVELS})` : ''}</Text>
        </Pressable>
      )}
      {hint && <Text style={{ fontSize: 16 * scale, color: colors.text, lineHeight: 24 * scale, textAlign: 'center' }}>{hint.text}</Text>}
      {level >= HINT_LEVELS && !revealed && ctx.answer && (
        <Pressable focusable accessibilityLabel="أرني الإجابة" accessibilityRole="button" style={s.revealBtn} onPress={() => { setRevealed(true); onHintLevelChange?.(HINT_LEVELS + 1); onReveal?.(); }}>
          <Text style={{ fontSize: 16 * scale, fontWeight: '800', color: '#fff' }}>أرني الإجابة</Text>
        </Pressable>
      )}
      {revealed && ctx.answer && <Text style={{ fontSize: 18 * scale, fontWeight: '800', color: colors.success }}>{getRevealHint(ctx).text}</Text>}
    </View>
  );
}

export function ProgressDots({ stageIndex, completed }: { stageIndex: number; completed?: boolean[] }) {
  const scale = useTextScale();
  return (
    <View style={s.dotsWrap} accessibilityLabel={`المرحلة ${stageIndex + 1} من ${LESSON_STAGES.length}: ${STAGE_LABELS_AR[LESSON_STAGES[stageIndex]]}`}>
      {LESSON_STAGES.map((st, i) => (
        <View key={st} style={s.dotCol}>
          <View style={[s.dot, i < stageIndex || completed?.[i] ? s.dotDone : i === stageIndex ? s.dotNow : s.dotTodo]}>
            <Text style={{ fontSize: 12 * scale, fontWeight: '800', color: i <= stageIndex ? '#fff' : colors.muted }}>{i < stageIndex || completed?.[i] ? '✓' : i + 1}</Text>
          </View>
          <Text style={{ fontSize: 10 * scale, color: i === stageIndex ? colors.text : colors.muted, fontWeight: i === stageIndex ? '800' : '400' }}>{STAGE_LABELS_AR[st]}</Text>
        </View>
      ))}
    </View>
  );
}

const BADGES: Record<MasteryStateName, { labelAr: string; icon: string; bg: string }> = {
  'not-started': { labelAr: 'لم تبدأ بعد', icon: '○', bg: '#E2E8F0' },
  learning: { labelAr: 'قيد التعلم', icon: '🌱', bg: '#FEF9C3' },
  'needs-review': { labelAr: 'تحتاج مراجعة', icon: '🔁', bg: '#FDE68A' },
  'temp-mastered': { labelAr: 'أتقنتها مؤقتًا', icon: '⭐', bg: '#BBF7D0' },
  'stable-mastered': { labelAr: 'إتقان ثابت', icon: '🏆', bg: '#86EFAC' },
};
export function SkillStateBadge({ state }: { state: MasteryStateName }) {
  const scale = useTextScale();
  const b = BADGES[state];
  return (
    <View style={[s.badge, { backgroundColor: b.bg }]} accessibilityLabel={`حالة المهارة: ${b.labelAr}`}>
      <Text style={{ fontSize: 13 * scale, fontWeight: '800', color: colors.text }}>{b.icon} {b.labelAr}</Text>
    </View>
  );
}

export function ConfirmExit({ visible, onStay, onExit, messageAr }: { visible: boolean; onStay: () => void; onExit: () => void; messageAr?: string }) {
  const scale = useTextScale();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onStay}>
      <View style={s.modalBg}>
        <View style={s.modalCard}>
          <Text style={{ fontSize: 19 * scale, fontWeight: '800', color: colors.text, textAlign: 'center' }}>{messageAr ?? 'هل تريد الخروج؟ تقدّمك محفوظ ويمكنك المتابعة لاحقًا.'}</Text>
          <Pressable focusable accessibilityLabel="البقاء ومتابعة التعلم" accessibilityRole="button" style={s.primaryBtn} onPress={onStay}>
            <Text style={{ fontSize: 17 * scale, fontWeight: '800', color: '#fff' }}>متابعة التعلم</Text>
          </Pressable>
          <Pressable focusable accessibilityLabel="الخروج الآن" accessibilityRole="button" style={s.secondaryBtn} onPress={onExit}>
            <Text style={{ fontSize: 17 * scale, fontWeight: '800', color: colors.text }}>خروج</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

export function PrimaryButton({ label, onPress, color = colors.violet, accessibilityLabel, accessibilityHint }: { label: string; onPress?: () => void; color?: string; accessibilityLabel?: string; accessibilityHint?: string }) {
  const scale = useTextScale();
  const { reduceMotion } = useSettings();
  const press = useRef(new Animated.Value(1)).current;
  return (
    <Animated.View style={{ transform: [{ scale: press }] }}>
      <Pressable focusable accessibilityLabel={accessibilityLabel ?? label} accessibilityHint={accessibilityHint} accessibilityRole="button" style={[s.primaryBtn, { backgroundColor: color }]} onPress={onPress}
        onPressIn={() => { if (!reduceMotion) Animated.spring(press, { toValue: 0.95, friction: 6, useNativeDriver: true }).start(); }}
        onPressOut={() => { if (!reduceMotion) Animated.spring(press, { toValue: 1, friction: 5, useNativeDriver: true }).start(); }}>
        <Text style={{ fontSize: 17 * scale, fontWeight: '800', color: '#fff' }}>{label}</Text>
      </Pressable>
    </Animated.View>
  );
}

let cardMountCount = 0;
export function Card({ children, animateIndex }: { children: ReactNode; animateIndex?: number }) {
  const { reduceMotion } = useSettings();
  const fade = useRef(new Animated.Value(reduceMotion ? 1 : 0)).current;
  const rise = useRef(new Animated.Value(reduceMotion ? 0 : 14)).current;
  useEffect(() => {
    if (reduceMotion) return;
    const delay = Math.min((animateIndex ?? cardMountCount++ % 5) * 70, 350);
    Animated.parallel([
      Animated.timing(fade, { toValue: 1, duration: 320, delay, useNativeDriver: true }),
      Animated.timing(rise, { toValue: 0, duration: 320, delay, useNativeDriver: true }),
    ]).start();
  }, [reduceMotion, fade, rise, animateIndex]);
  return <Animated.View style={[s.card, { opacity: fade, transform: [{ translateY: rise }] }]}>{children}</Animated.View>;
}

const s = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: MIN_TOUCH },
  backBtn: { minHeight: MIN_TOUCH, minWidth: MIN_TOUCH, justifyContent: 'center', paddingHorizontal: spacing.xs, borderRadius: radii.button, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border },
  audioBtn: { minHeight: MIN_TOUCH, minWidth: MIN_TOUCH, alignItems: 'center', justifyContent: 'center', borderRadius: radii.button, backgroundColor: colors.surfaceAlt, borderWidth: 1, borderColor: colors.border },
  choice: { minHeight: MIN_TOUCH, minWidth: 64, backgroundColor: colors.card, borderRadius: radii.card, paddingVertical: 12, paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: colors.border },
  choiceCorrect: { backgroundColor: colors.correctBg, borderColor: colors.success },
  choiceWrong: { backgroundColor: colors.wrongBg, borderColor: colors.gentleWrong },
  choiceSelected: { borderColor: colors.violet, backgroundColor: colors.surfaceAlt },
  choiceDisabled: { opacity: 0.45 },
  hintWrap: { alignItems: 'center', gap: spacing.sm, width: '100%' },
  hintBtn: { minHeight: MIN_TOUCH, backgroundColor: colors.gold, borderRadius: radii.button, paddingHorizontal: 22, justifyContent: 'center' },
  revealBtn: { minHeight: MIN_TOUCH, backgroundColor: colors.info, borderRadius: radii.button, paddingHorizontal: 22, justifyContent: 'center' },
  dotsWrap: { flexDirection: 'row', justifyContent: 'space-between', width: '100%', paddingHorizontal: 2 },
  dotCol: { alignItems: 'center', gap: 3, flex: 1 },
  dot: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  dotDone: { backgroundColor: colors.success },
  dotNow: { backgroundColor: colors.violet },
  dotTodo: { backgroundColor: colors.border },
  badge: { borderRadius: radii.chip, paddingVertical: 5, paddingHorizontal: 12, alignSelf: 'flex-start' },
  modalBg: { flex: 1, backgroundColor: 'rgba(30,41,59,0.55)', alignItems: 'center', justifyContent: 'center', padding: spacing.lg },
  modalCard: { backgroundColor: colors.card, borderRadius: radii.card, padding: spacing.lg, gap: spacing.md, width: '100%', maxWidth: 420 },
  primaryBtn: { minHeight: MIN_TOUCH, backgroundColor: colors.violet, borderRadius: radii.button, paddingHorizontal: 26, alignItems: 'center', justifyContent: 'center' },
  secondaryBtn: { minHeight: MIN_TOUCH, backgroundColor: colors.card, borderRadius: radii.button, paddingHorizontal: 26, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: colors.border },
  card: { backgroundColor: colors.card, borderRadius: radii.card, padding: spacing.md, gap: spacing.sm, width: '100%' },
  previewBanner: { backgroundColor: colors.gold, paddingVertical: 8, paddingHorizontal: spacing.md, alignItems: 'center' },
  restBg: { flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center', padding: spacing.xl, gap: spacing.md },
  themeBanner: { borderRadius: radii.card, borderWidth: 2, paddingVertical: 8, paddingHorizontal: spacing.md, marginTop: spacing.sm },
  progressTrack: { height: 14, borderRadius: 7, backgroundColor: colors.border, overflow: 'hidden', width: '100%' },
  progressFill: { height: '100%', borderRadius: 7 },
});
