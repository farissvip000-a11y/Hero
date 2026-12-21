// Data wiring for the audio lifecycle gate (see src/engine/audioGate.ts).
// Approved clips drop in by key: when Fariss approves a re-recorded clip,
// its review-status becomes 'approved' (and poem timings are re-aligned
// for real), and every gate below opens for that key with no code change.

// Cycle 2: key-existence list only (45KB) instead of clips.ts (286KB
// of asset requires) so the clip map stays in the lazy speak chunk.
// Regenerate with scripts/build-clips-keys.py after clips.ts changes.
import CLIP_KEYS from './clips-keys.json';
import { getClipReviewStatus, isPartialMachineVerified } from './reviewStatus';
import { IS_TRIAL_BUILD } from '../version';

const CLIP_KEY_SET = new Set(CLIP_KEYS as string[]);
// Cycle 2: gate fields only (33KB) instead of full timings.json (439KB) —
// this module rides in the initial bundle via speak.ts. Full word
// timings load lazily in SyncReader. Regenerate with
// scripts/build-gate-meta.py whenever timings.json changes.
import TIMINGS from './timings-gate.json';
import {
  clipUsability,
  isClipBlocked,
  isMachineVerifiedQuran,
  lessonAudioAllowed,
  MACHINE_VERIFIED_LABEL_AR,
  MACHINE_VERIFIED_PARTIAL_LABEL_AR,
  type ClipUsability,
  type LessonGateMode,
  type TimingGateMeta,
} from '../engine/audioGate';

export { MACHINE_VERIFIED_LABEL_AR, MACHINE_VERIFIED_PARTIAL_LABEL_AR };

/**
 * Gate mode for Recovery lessons/games in THIS build: trial builds
 * admit machine-verified clips (labeled); final builds keep the
 * approved-only gate unchanged. Flip via IS_TRIAL_BUILD (version.ts).
 */
export const RECOVERY_AUDIO_MODE: LessonGateMode = IS_TRIAL_BUILD ? 'trial' : 'approved-only';

const TIMING_MAP = TIMINGS as unknown as Record<string, TimingGateMeta>;

export type { ClipUsability };

export function getClipUsability(key: string): ClipUsability {
  return clipUsability(key, CLIP_KEY_SET.has(key), getClipReviewStatus(key), TIMING_MAP[key]);
}

/** True when the clip must never play (audio speaks different words). */
export function isBlockedClip(key: string): boolean {
  return isClipBlocked(getClipUsability(key));
}

/** Approved-only gate for published Recovery lessons. */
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

/** Non-Quran clip with converged machine verification (trial playback). */
export function isMachineVerifiedClip(key: string): boolean {
  return getClipUsability(key) === 'machine-verified';
}

/** Partial convergence (e.g. Qaida qaaf) — label must say «جزئي». */
export function isPartialMachineVerifiedClip(key: string): boolean {
  return isMachineVerifiedClip(key) && isPartialMachineVerified(key);
}

/** Honest trial label for a machine-verified clip (partial-aware). */
export function machineVerifiedLabelAr(key: string): string {
  return isPartialMachineVerifiedClip(key) ? MACHINE_VERIFIED_PARTIAL_LABEL_AR : MACHINE_VERIFIED_LABEL_AR;
}


export function canUseInLesson(key: string, mode: LessonGateMode): boolean {
  return lessonAudioAllowed(getClipUsability(key), mode);
}

/** Trial-lesson gate: approved + machine-verified (Quran reciter + non-Quran). */
export function canUseInTrialLesson(key: string): boolean {
  return canUseInLesson(key, 'trial');
}

/** Arabic notice shown instead of playing a blocked/unapproved clip. */
export const AUDIO_PENDING_NOTICE_AR =
  '🔇 صوت هذا الدرس قيد التسجيل الصحيح — تدرّب الآن بالقراءة واللمس، وسيصلك الصوت المعتمد قريبًا.';
