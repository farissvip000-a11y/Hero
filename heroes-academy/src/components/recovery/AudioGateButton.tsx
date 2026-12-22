// Gated audio for Recovery (PRODUCT_SPEC_01 §2.1, A7; meeting 005 trial gate):
//  - The speaker button exists ONLY for gate-approved clips; otherwise
//    it is absent entirely (no disabled button to confuse the child).
//    One lesson-start notice covers the pending state.
//  - Quran steps (Fariss 19:27): play ONLY an official-reciter clip
//    with attribution that Fariss human-approved OR that carries
//    converged machine verification (director decision under his
//    bypass rule — trial playback labeled «تحقق آلي — قبول فارس معلّق»
//    with reciter + source attribution). Otherwise a text-only state
//    «التلاوة بصوت القارئ قريبًا» — never TTS, never a substitute voice.
//  - Non-Quran clips (meeting 005, restoring the v0.8.1/v0.9.2 trial
//    path the v0.10.0 tree removed): trial builds play machine-verified
//    human recordings AND generated-pending clips, labeled honestly
//    «تحقق آلي/مولّد — اعتماد فارس النهائي لاحقًا» (partial: «تحقق آلي
//    جزئي — …»). Neither is human approval; Fariss's listening remains
//    the final gate and his recordings override. Final builds
//    (IS_TRIAL_BUILD=false) keep approved-only unchanged. Held clips
//    (taa' ar_name_16) never play in any build.
//  - playClip has no TTS fallback path; Recovery code never calls TTS.
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radii, spacing, MIN_TOUCH } from '../../theme/colors';
import { useTextScale } from '../hooks';
import {
  canUseInLesson,
  isApprovedClip,
  isGeneratedPendingClip,
  isMachineVerifiedClip,
  isMachineVerifiedQuranClip,
  isPartialMachineVerifiedClip,
  RECOVERY_AUDIO_MODE,
  trialAudioLabelAr,
  TRIAL_AUDIO_LABEL_AR,
} from '../../audio/approval';
import {
  AUDIO_PENDING_LESSON_AR,
  QURAN_MACHINE_VERIFIED_LABEL_AR,
  QURAN_PENDING_NOTICE_AR,
  recoveryAudioAllowed,
} from '../../recovery/progress';
import { QuranRepeatBar } from './QuranRepeatBar';

const LETTER_CHARS = ['أ', 'ب', 'ت', 'ث', 'ج', 'ح', 'خ', 'د', 'ذ', 'ر', 'ز', 'س', 'ش', 'ص', 'ض', 'ط', 'ظ', 'ع', 'غ', 'ف', 'ق', 'ك', 'ل', 'م', 'ن', 'ه', 'و', 'ي'];
const HARAKA_MARKS: Record<string, string> = { fatha: 'َ', damma: 'ُ', kasra: 'ِ', sukun: 'ْ', shadda: 'ّ', maddAlif: 'ا', maddWaw: 'و', maddYa: 'ي' };
const toArabicDigits = (n: number) => String(n).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)]);

/**
 * Visible per-clip label (restored from v0.9.2): identical «اسمع»
 * buttons under several ayahs/harakat left a weak reader unable to map
 * button→item. The label names the item: «اسمع الآية ١», «اسمع بَ».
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

export interface AudioGateInput {
  audioKeys: string[];
  audioSource?: string;
  contentCategory?: 'general' | 'quran';
  reciter?: { reciterAr: string; sourceUrl: string; terms: string };
  quranText?: string;
  quranRef?: string;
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
      // Build-flag gate (meeting 005): trial builds admit
      // machine-verified + generated-pending clips (labeled); final
      // builds keep approved-only (RECOVERY_AUDIO_MODE). Quran steps
      // additionally require reciter meta + approved/MV in
      // recoveryAudioAllowed, so pending Quran never slips through.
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

/** True when this step plays any clip on trial status alone (MV/generated). */
export function stepUsesTrialAudio(input: AudioGateInput): boolean {
  return playableKeys(input).some(
    (key) => isMachineVerifiedClip(key) || isGeneratedPendingClip(key),
  );
}

/**
 * Honest trial label for this step's non-Quran playback: partial MV
 * wins («جزئي»), mixed MV+generated uses the combined label, pure
 * generated/MV use their own. Null when everything is human-approved.
 */
export function stepTrialAudioLabelAr(input: AudioGateInput): string | null {
  const keys = playableKeys(input);
  const labels = new Set(keys.map((k) => trialAudioLabelAr(k)).filter(Boolean) as string[]);
  if (labels.size === 0) return null;
  if (keys.some((k) => isPartialMachineVerifiedClip(k)) && labels.size === 1) {
    return [...labels][0];
  }
  if (labels.size > 1) return TRIAL_AUDIO_LABEL_AR;
  return [...labels][0];
}

/** Reciter + source attribution line for Quran playback. */
export function quranAttributionAr(reciter?: { reciterAr: string; sourceUrl: string }): string | null {
  if (!reciter) return null;
  const source = reciter.sourceUrl.includes('alquran.cloud') ? ' · المصدر: AlQuran Cloud (alquran.cloud)' : '';
  return `بصوت القارئ: ${reciter.reciterAr}${source}`;
}

export function AudioGateButton({ input }: { input: AudioGateInput }) {
  const scale = useTextScale();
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
      {quran ? (
        // Meeting 005 (Team 3): numbered ayah buttons + repeat engine
        // (ayah ×1/3/5/10/∞, range, whole-surah loop, stop, counter).
        <QuranRepeatBar audioKeys={input.audioKeys} />
      ) : (
      <View style={s.row}>
        {keys.map((key) => (
          <Pressable
            key={key}
            focusable
            accessibilityRole="button"
            accessibilityLabel={quran ? 'اسمع التلاوة بصوت القارئ' : trialAudioLabelAr(key) ? `اسمع الصوت (${trialAudioLabelAr(key)})` : 'اسمع الصوت المعتمد'}
            style={[s.playBtn, playingKey === key && s.playBtnActive]}
            onPress={async () => {
              setPlayingKey(key);
              setFailed(false);
              const { playApprovedClip } = await import('./playApprovedClip');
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
      )}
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
      {!quran && stepTrialAudioLabelAr(input) ? (
        <View style={s.trialChip} accessibilityLabel={stepTrialAudioLabelAr(input)!}>
          <Text style={{ fontSize: 13 * scale, fontWeight: '800', color: colors.text, textAlign: 'center' }}>
            🧪 {stepTrialAudioLabelAr(input)}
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
        style={[s.playBtn, playing && s.playBtnActive]}
        onPress={async () => {
          // Shared queue player: basmala stop/highlight stay consistent
          // with the repeat bar; gate already checked via playableKeys.
          setPlaying(true);
          setFailed(false);
          const { buildRepeatQueue, sharedQuranPlayer } = await import('../../audio/quranQueue');
          const played = await sharedQuranPlayer.play(buildRepeatQueue([key], 1));
          setPlaying(false);
          if (played !== 1) setFailed(true);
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
    minHeight: MIN_TOUCH,
    minWidth: 140,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.button,
    backgroundColor: colors.sky,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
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
