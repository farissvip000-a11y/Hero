// Approved-only audio for Recovery (PRODUCT_SPEC_01 §2.1, A7):
//  - The speaker button exists ONLY for gate-approved clips; otherwise
//    it is absent entirely (no disabled button to confuse the child).
//    One lesson-start notice covers the pending state.
//  - Quran steps (Fariss 19:27): play ONLY an official-reciter clip
//    with attribution that Fariss human-approved OR that carries
//    converged machine verification (director decision under his
//    bypass rule — trial playback labeled «تحقق آلي — قبول فارس معلّق»
//    with reciter + source attribution). Otherwise a text-only state
//    «التلاوة بصوت القارئ قريبًا» — never TTS, never a substitute voice.
//  - Non-Quran clips: approved, plus (trial builds only, 2026-12-21
//    gate fix) machine-verified human recordings labeled «تحقق آلي —
//    اعتماد فارس النهائي عند عودته» (partial convergence: «تحقق آلي
//    جزئي — …»). Machine verification never substitutes for Fariss's
//    listening judgment; unverified pending clips stay silent. Final
//    builds (IS_TRIAL_BUILD=false) keep approved-only unchanged.
//  - playClip has no TTS fallback path; Recovery code never calls TTS.
import { useState } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { colors, radii, spacing, MIN_TOUCH, touchV3 } from '../../theme/colors';
import { useTextScale } from '../hooks';
import { playApprovedClip } from './playApprovedClip';
import { canUseInLesson, isApprovedClip, isMachineVerifiedClip, isMachineVerifiedQuranClip, isPartialMachineVerifiedClip, machineVerifiedLabelAr, RECOVERY_AUDIO_MODE } from '../../audio/approval';
import {
  AUDIO_PENDING_LESSON_AR,
  QURAN_MACHINE_VERIFIED_LABEL_AR,
  QURAN_PENDING_NOTICE_AR,
  recoveryAudioAllowed,
} from '../../recovery/progress';

export interface AudioGateInput {
  audioKeys: string[];
  audioSource?: string;
  contentCategory?: 'general' | 'quran';
  reciter?: { reciterAr: string; sourceUrl: string; terms: string };
  quranText?: string;
  quranRef?: string;
}

const LETTER_CHARS = ['أ', 'ب', 'ت', 'ث', 'ج', 'ح', 'خ', 'د', 'ذ', 'ر', 'ز', 'س', 'ش', 'ص', 'ض', 'ط', 'ظ', 'ع', 'غ', 'ف', 'ق', 'ك', 'ل', 'م', 'ن', 'ه', 'و', 'ي'];
const HARAKA_MARKS: Record<string, string> = { fatha: 'َ', damma: 'ُ', kasra: 'ِ', sukun: 'ْ', shadda: 'ّ', maddAlif: 'ا', maddWaw: 'و', maddYa: 'ي' };
const toArabicDigits = (n: number) => String(n).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)]);

/**
 * Visible per-clip label (button audit 2026-12-21 §3.2): identical «اسمع»
 * buttons under several ayahs/harakat left a weak reader unable to map
 * button→item. The label now names the item: «اسمع الآية ١», «اسمع بَ».
 */
export function clipButtonLabelAr(key: string): string {
  const q = key.match(/^quran_(\d+)_(\d+)$/);
  if (q) return `اسمع الآية ${toArabicDigits(Number(q[2]))}`;
  if (key === 'quran_basmala') return 'اسمع البسملة';
  const h = key.match(/^ar_haraka_(\d+)_(\w+)$/);
  if (h) {
    const letter = LETTER_CHARS[Number(h[1]) - 1] ?? '';
    const mark = HARAKA_MARKS[h[2]] ?? '';
    if (letter && mark) return `اسمع ${letter}${mark}`;
  }
  const nm = key.match(/^ar_name_(\d+)$/);
  if (nm) return `اسمع اسم ${LETTER_CHARS[Number(nm[1]) - 1] ?? 'الحرف'}`;
  const sd = key.match(/^ar_sound_(\d+)$/);
  if (sd) return `اسمع صوت ${LETTER_CHARS[Number(sd[1]) - 1] ?? 'الحرف'}`;
  return 'اسمع';
}

export function isQuranStep(input: AudioGateInput): boolean {
  return input.contentCategory === 'quran' || input.audioSource === 'quran-reciter';
}

/** Keys in this step that may actually play right now. */
export function playableKeys(input: AudioGateInput): string[] {
  return input.audioKeys.filter((key) =>
    recoveryAudioAllowed({
      contentCategory: input.contentCategory,
      audioSource: input.audioSource as 'human' | 'tts' | 'quran-reciter' | undefined,
      hasReciterMeta: !!input.reciter,
      // Build-flag gate: trial builds admit machine-verified clips;
      // final builds keep approved-only (RECOVERY_AUDIO_MODE).
      clipApproved: canUseInLesson(key, RECOVERY_AUDIO_MODE),
      clipMachineVerified: isMachineVerifiedQuranClip(key),
    }),
  );
}

/** True when this step plays reciter audio on machine verification alone. */
export function stepUsesMachineVerifiedQuran(input: AudioGateInput): boolean {
  if (!isQuranStep(input)) return false;
  return playableKeys(input).some((key) => !isApprovedClip(key) && isMachineVerifiedQuranClip(key));
}

/** True when this step plays any clip on machine verification alone. */
export function stepUsesMachineVerified(input: AudioGateInput): boolean {
  return playableKeys(input).some(
    (key) => !isApprovedClip(key) && (isMachineVerifiedClip(key) || isMachineVerifiedQuranClip(key)),
  );
}

/** Trial label for this step's machine-verified playback (partial-aware). */
export function stepMachineVerifiedLabelAr(input: AudioGateInput): string | null {
  const mv = playableKeys(input).filter((key) => isMachineVerifiedClip(key));
  if (mv.length === 0) return null;
  return mv.some((key) => isPartialMachineVerifiedClip(key))
    ? machineVerifiedLabelAr(mv.find((key) => isPartialMachineVerifiedClip(key))!)
    : machineVerifiedLabelAr(mv[0]);
}

/** Reciter + source attribution line for Quran playback. */
export function quranAttributionAr(reciter?: { reciterAr: string; sourceUrl: string }): string | null {
  if (!reciter) return null;
  const source = reciter.sourceUrl.includes('alquran.cloud') ? ' · المصدر: AlQuran Cloud (alquran.cloud)' : '';
  return `بصوت القارئ: ${reciter.reciterAr}${source}`;
}

export function AudioGateButton({ input }: { input: AudioGateInput }) {
  const scale = useTextScale();
  const { width } = useWindowDimensions();
  const tablet = width >= 700;
  const [playingKey, setPlayingKey] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const quran = isQuranStep(input);
  const keys = playableKeys(input);

  if (input.audioKeys.length === 0 && !quran) return null;

  if (keys.length === 0) {
    if (quran) {
      return (
        <View style={s.quranBox} accessibilityLabel={QURAN_PENDING_NOTICE_AR}>
          {input.quranText ? (
            <Text style={{ fontSize: 22 * scale, fontWeight: '800', color: colors.text, textAlign: 'center', lineHeight: 34 * scale }}>
              {input.quranText}
            </Text>
          ) : null}
          {input.quranRef ? (
            <Text style={{ fontSize: 14 * scale, color: colors.muted, textAlign: 'center' }}>{input.quranRef}</Text>
          ) : null}
          <Text style={{ fontSize: 15 * scale, fontWeight: '700', color: colors.muted, textAlign: 'center' }}>
            📖 {QURAN_PENDING_NOTICE_AR}
          </Text>
        </View>
      );
    }
    // Non-Quran pending audio: no button at all — the lesson-start
    // notice explains it once (PRODUCT_SPEC_01 §2.1).
    return null;
  }

  return (
    <View style={{ alignItems: 'center', gap: spacing.xs }}>
      {input.quranText && quran ? (
        <Text style={{ fontSize: 22 * scale, fontWeight: '800', color: colors.text, textAlign: 'center', lineHeight: 34 * scale }}>
          {input.quranText}
        </Text>
      ) : null}
      <View style={s.row}>
        {keys.map((key) => (
          <Pressable
            key={key}
            focusable
            accessibilityRole="button"
            accessibilityLabel={quran ? 'اسمع التلاوة بصوت القارئ' : isMachineVerifiedClip(key) ? `اسمع الصوت (${machineVerifiedLabelAr(key)})` : 'اسمع الصوت المعتمد'}
            style={[s.playBtn, tablet && s.playBtnTablet, playingKey === key && s.playBtnActive]}
            onPress={async () => {
              setPlayingKey(key);
              setFailed(false);
              const ok = await playApprovedClip(key);
              setPlayingKey(null);
              if (!ok) setFailed(true);
            }}
          >
            <Text style={{ fontSize: 19 * scale, fontWeight: '800', color: '#fff' }}>
              {playingKey === key ? '🔊…' : `🔊 ${clipButtonLabelAr(key)}`}
            </Text>
          </Pressable>
        ))}
      </View>
      {!quran && stepMachineVerifiedLabelAr(input) ? (
        <View style={s.trialChip} accessibilityLabel={stepMachineVerifiedLabelAr(input)!}>
          <Text style={{ fontSize: 13 * scale, fontWeight: '800', color: colors.text, textAlign: 'center' }}>
            🧪 {stepMachineVerifiedLabelAr(input)}
          </Text>
        </View>
      ) : null}
      {quran && input.reciter ? (
        <Text style={{ fontSize: 13 * scale, color: colors.muted, textAlign: 'center' }}>
          {quranAttributionAr(input.reciter)}
        </Text>
      ) : null}
      {quran && stepUsesMachineVerifiedQuran(input) ? (
        <View style={s.trialChip} accessibilityLabel={QURAN_MACHINE_VERIFIED_LABEL_AR}>
          <Text style={{ fontSize: 13 * scale, fontWeight: '800', color: colors.text, textAlign: 'center' }}>
            🧪 {QURAN_MACHINE_VERIFIED_LABEL_AR}
          </Text>
        </View>
      ) : null}
      {failed && (
        <Text style={{ fontSize: 14 * scale, color: colors.muted, textAlign: 'center' }}>
          تعذّر تشغيل الصوت الآن — تابع بالصور واللمس.
        </Text>
      )}
    </View>
  );
}

/**
 * Lesson-start basmala playback (Fariss decision 2026-12-21 «البسملة مقطع
 * مستقل»): plays ONLY the independent official-reciter basmala clip
 * (quran_basmala) through the same Quran gate as ayah clips — reciter
 * attribution + «تحقق آلي — قبول فارس معلّق» label ride the step's gate
 * button below. The basmala header itself stays separate and unnumbered,
 * exactly as in the book/mushaf. If the clip is not gate-playable, no
 * button renders (text-only header — never TTS, never a substitute).
 */
export function BasmalaAudioButton({ input }: { input: AudioGateInput }) {
  const scale = useTextScale();
  const { width } = useWindowDimensions();
  const tablet = width >= 700;
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);
  const keys = playableKeys(input);
  if (!isQuranStep(input) || keys.length === 0) return null;
  const key = keys[0];
  return (
    <View style={{ alignItems: 'center', gap: spacing.xs }}>
      <Pressable
        focusable
        accessibilityRole="button"
        accessibilityLabel="اسمع البسملة بصوت القارئ"
        style={[s.playBtn, tablet && s.playBtnTablet, playing && s.playBtnActive]}
        onPress={async () => {
          setPlaying(true);
          setFailed(false);
          const ok = await playApprovedClip(key);
          setPlaying(false);
          if (!ok) setFailed(true);
        }}
      >
        <Text style={{ fontSize: 19 * scale, fontWeight: '800', color: '#fff' }}>
          {playing ? '🔊…' : '🔊 اسمع البسملة'}
        </Text>
      </Pressable>
      {failed && (
        <Text style={{ fontSize: 14 * scale, color: colors.muted, textAlign: 'center' }}>
          تعذّر تشغيل الصوت الآن — تابع بالصور واللمس.
        </Text>
      )}
    </View>
  );
}

/** Shown once at lesson start when any step audio is still pending. */
export function LessonAudioNotice({ anyPending }: { anyPending: boolean }) {
  const scale = useTextScale();
  if (!anyPending) return null;
  return (
    <View style={s.notice} accessibilityLabel={AUDIO_PENDING_LESSON_AR}>
      <Text style={{ fontSize: 16 * scale, fontWeight: '700', color: colors.text, textAlign: 'center' }}>
        🔇 {AUDIO_PENDING_LESSON_AR}
      </Text>
    </View>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', gap: spacing.sm, justifyContent: 'center', flexWrap: 'wrap' },
  notice: {
    backgroundColor: colors.surfaceAlt,
    borderRadius: radii.card,
    borderWidth: 2,
    borderColor: colors.gold,
    padding: spacing.md,
    minHeight: MIN_TOUCH,
    justifyContent: 'center',
  },
  quranBox: {
    backgroundColor: colors.card,
    borderRadius: radii.card,
    borderWidth: 2,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.xs,
  },
  playBtn: {
    // Design v3 lesson speaker target: 68px phone / 80px tablet (CHECKS_V3 §2).
    minHeight: touchV3.speaker,
    minWidth: 160,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.button,
    backgroundColor: colors.sky,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  playBtnTablet: { minHeight: touchV3.speakerTablet, minWidth: 180 },
  playBtnActive: { backgroundColor: colors.green },
  trialChip: {
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.gold,
    borderRadius: radii.chip,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
});
