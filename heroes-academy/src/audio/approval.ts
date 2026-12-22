// Data wiring for the audio lifecycle gate (see src/engine/audioGate.ts).
// Approved clips drop in by key: when Fariss approves a re-recorded clip,
// its review-status becomes 'approved' (and poem timings are re-aligned
// for real), and every gate below opens for that key with no code change.

// Cycle 2: key-existence list only (45KB) instead of clips.ts (286KB
// of asset requires) so the clip map stays in the lazy speak chunk.
// Regenerate with scripts/build-clips-keys.py after clips.ts changes.
import CLIP_KEYS from './clips-keys.json';
import { getClipReviewStatus, isPartialMachineVerified } from './reviewStatus';

const CLIP_KEY_SET = new Set(CLIP_KEYS as string[]);
// Cycle 2: gate fields only (33KB) instead of full timings.json (439KB) —
// this module rides in the initial bundle via speak.ts. Full word
// timings load lazily in SyncReader. Regenerate with
// scripts/build-gate-meta.py whenever timings.json changes.
import TIMINGS from './timings-gate.json';
import {
  clipUsability,
  GENERATED_PENDING_LABEL_AR,
  isClipBlocked,
  isMachineVerifiedQuran,
  lessonAudioAllowed,
  MACHINE_VERIFIED_LABEL_AR,
  MACHINE_VERIFIED_PARTIAL_LABEL_AR,
  TRIAL_AUDIO_LABEL_AR,
  type ClipUsability,
  type LessonGateMode,
  type TimingGateMeta,
} from '../engine/audioGate';

const TIMING_MAP = TIMINGS as unknown as Record<string, TimingGateMeta>;

export type { ClipUsability };
export { GENERATED_PENDING_LABEL_AR, MACHINE_VERIFIED_LABEL_AR, MACHINE_VERIFIED_PARTIAL_LABEL_AR, TRIAL_AUDIO_LABEL_AR };

/**
 * Trial build flag (restored meeting 005; was IS_TRIAL_BUILD in
 * version.ts at v0.9.2): while true, Recovery lessons/games use the
 * 'trial' audio gate — approved + machine-verified + generated-pending
 * clips, honestly labeled «تحقق آلي/مولّد — اعتماد فارس النهائي
 * لاحقًا». A final build sets this false and the approved-only gate
 * applies unchanged. Quran pending clips stay blocked in both.
 */
export const IS_TRIAL_BUILD = true;

/** Gate mode for Recovery lessons/games in THIS build. */
export const RECOVERY_AUDIO_MODE: LessonGateMode = IS_TRIAL_BUILD ? 'trial' : 'approved-only';

export function getClipUsability(key: string): ClipUsability {
  return clipUsability(key, CLIP_KEY_SET.has(key), getClipReviewStatus(key), TIMING_MAP[key]);
}

/** True when the clip must never play (audio speaks different words). */
export function isBlockedClip(key: string): boolean {
  return isClipBlocked(getClipUsability(key));
}

/** Human-approved only (final gate; trial builds use RECOVERY_AUDIO_MODE). */
export function isApprovedClip(key: string): boolean {
  return getClipUsability(key) === 'approved';
}

/**
 * Official-reciter Quran clip with converged machine verification
 * (trial playback under Fariss's bypass rule; not human approval).
 */
export function isMachineVerifiedQuranClip(key: string): boolean {
  return isMachineVerifiedQuran(key, getClipReviewStatus(key)) && getClipUsability(key) === 'machine-verified-quran';
}

export function canUseInLesson(key: string, mode: LessonGateMode): boolean {
  return lessonAudioAllowed(getClipUsability(key), mode);
}

/** Non-Quran clip with converged machine verification (trial playback). */
export function isMachineVerifiedClip(key: string): boolean {
  return getClipUsability(key) === 'machine-verified';
}

/** Partial convergence (Qaida qaaf ar_name_21) — label must say «جزئي». */
export function isPartialMachineVerifiedClip(key: string): boolean {
  return isMachineVerifiedClip(key) && isPartialMachineVerified(key);
}

/** Generated clip still awaiting Fariss's listening (trial playback, labeled). */
export function isGeneratedPendingClip(key: string): boolean {
  return getClipUsability(key) === 'pending';
}

/**
 * Honest trial label for one clip, or null when it needs none
 * (human-approved) / cannot play. Never claims approval.
 */
export function trialAudioLabelAr(key: string): string | null {
  const u = getClipUsability(key);
  if (u === 'machine-verified') {
    return isPartialMachineVerifiedClip(key)
      ? MACHINE_VERIFIED_PARTIAL_LABEL_AR
      : MACHINE_VERIFIED_LABEL_AR;
  }
  if (u === 'pending') return GENERATED_PENDING_LABEL_AR;
  return null;
}

/** Trial-lesson gate: approved + machine-verified + generated-pending (Quran reciter MV only). */
export function canUseInTrialLesson(key: string): boolean {
  return canUseInLesson(key, 'trial');
}

/** Arabic notice shown instead of playing a blocked/unapproved clip. */
export const AUDIO_PENDING_NOTICE_AR =
  '🔇 صوت هذا الدرس قيد التسجيل الصحيح — تدرّب الآن بالقراءة واللمس، وسيصلك الصوت المعتمد قريبًا.';
